"""DLO template catalog, XML variable dictionaries, docx merge and PDF conversion."""
import json
import re
import threading
import uuid
import zipfile
from datetime import datetime, timezone
from email.parser import BytesParser
from email.policy import default
from io import BytesIO
from pathlib import Path
from urllib.parse import parse_qs, quote, unquote, urlparse
from xml.etree import ElementTree as ET
from xml.sax.saxutils import escape

BASE = Path(__file__).resolve().parent.parent
ROOT = BASE / "data" / "templates"
LOCK = threading.Lock()
TOKEN = re.compile(r"\{([A-Za-z][A-Za-z0-9_]{0,40})\}")
NAME = re.compile(r"^[a-z][a-z0-9_]{0,40}$")
ID = re.compile(r"^[a-f0-9-]{8,40}$")
MAX_DOCX = 8 * 1024 * 1024
MAX_JSON = 64 * 1024
SOURCE_FIELDS = [
    ("case_id", "Case number"),
    ("waiver_no", "Waiver number"),
    ("applicant_name", "Applicant name"),
    ("applicant_addr", "Applicant address"),
    ("lot_description", "Lot description"),
    ("fee_amount", "Fee amount"),
    ("letter_date", "Letter date"),
    ("language", "Letter language"),
    ("dlo_name", "DLO name"),
    ("dlo_addr", "DLO address"),
    ("dlo_phone", "DLO phone"),
]
SEED_VARIABLES = [
    ("applicant_addr", "Applicant address", "applicant_addr", "Correspondence address"),
    ("applicant_name", "Applicant name", "applicant_name", "Name of the applicant"),
    ("case_id", "Case number", "case_id", "Waiver case number"),
    ("dlo_addr", "DLO address", "dlo_addr", "District Lands Office address"),
    ("dlo_name", "DLO name", "dlo_name", "District Lands Office name"),
    ("dlo_phone", "DLO phone", "dlo_phone", "District Lands Office telephone"),
    ("fee_amount", "Fee amount", "fee_amount", "Fee payable on the case"),
    ("letter_date", "Letter date", "letter_date", "Date printed on the letter"),
    ("lot_description", "Lot description", "lot_description", "Land lot on the case"),
    ("waiver_no", "Waiver number", "waiver_no", "Waiver reference"),
]
SEED_DLOS = {
    "Islands": "IS",
    "Kowloon East": "KE",
    "Sha Tin": "ST",
}
W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"


def now():
    return datetime.now(timezone.utc).isoformat()


def ensure_dirs():
    for name in ("dictionaries", "letters", "merged"):
        (ROOT / name).mkdir(parents=True, exist_ok=True)


def dlo_name(value):
    text = str(value or "").strip()
    if not text or len(text) > 80 or any(ch in text for ch in "/\\\0"):
        raise ValueError("Choose a DLO.")
    return text


def dict_path(dlo):
    return ROOT / "dictionaries" / (quote(dlo, safe="") + ".xml")


def catalog_path():
    return ROOT / "catalog.json"


def read_catalog():
    path = catalog_path()
    if not path.exists():
        return {"templates": []}
    return json.loads(path.read_text(encoding="utf-8"))


def write_catalog(catalog):
    catalog_path().write_text(json.dumps(catalog, indent=2), encoding="utf-8")


def write_dictionary(dlo, variables):
    root = ET.Element("dictionary", dlo=dlo)
    for item in variables:
        ET.SubElement(
            root,
            "variable",
            name=item["name"],
            label=item["label"],
            mapsTo=item["mapsTo"],
            description=item.get("description") or "",
        )
    tree = ET.ElementTree(root)
    ET.indent(tree, space="  ")
    path = dict_path(dlo)
    tree.write(path, encoding="utf-8", xml_declaration=True)
    return path.read_text(encoding="utf-8")


def read_dictionary(dlo):
    path = dict_path(dlo)
    if not path.exists():
        write_dictionary(dlo, [
            {"name": name, "label": label, "mapsTo": maps, "description": description}
            for name, label, maps, description in SEED_VARIABLES
        ])
    root = ET.parse(path).getroot()
    variables = []
    for node in root.findall("variable"):
        variables.append({
            "name": node.get("name") or "",
            "label": node.get("label") or "",
            "mapsTo": node.get("mapsTo") or "",
            "description": node.get("description") or "",
        })
    return variables, path.read_text(encoding="utf-8")


def tokens_in(text):
    return sorted(set(TOKEN.findall(text or "")))


def xml_text(value):
    return escape(str(value), {"'": "&apos;", '"': "&quot;"})


def docx_bytes(lines):
    body = []
    for index, line in enumerate(lines):
        size = 30 if index == 0 else 24
        bold = "<w:b/>" if index == 0 else ""
        body.append(
            '<w:p><w:pPr><w:spacing w:after="120"/></w:pPr><w:r><w:rPr>'
            '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Microsoft JhengHei"/>'
            f'<w:sz w:val="{size}"/>{bold}</w:rPr>'
            f'<w:t xml:space="preserve">{xml_text(line)}</w:t></w:r></w:p>'
        )
    document = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        f'<w:document xmlns:w="{W_NS}"><w:body>'
        + "".join(body)
        + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'
        '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>'
        "</w:sectPr></w:body></w:document>"
    )
    files = {
        "[Content_Types].xml": (
            '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
            "</Types>"
        ),
        "_rels/.rels": (
            '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
            "</Relationships>"
        ),
        "word/document.xml": document,
    }
    buffer = BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, content in files.items():
            archive.writestr(name, content)
    return buffer.getvalue()


def docx_plain(data):
    with zipfile.ZipFile(BytesIO(data)) as archive:
        names = [name for name in archive.namelist() if name.startswith("word/") and name.endswith(".xml")]
        chunks = []
        for name in names:
            xml = archive.read(name).decode("utf-8")
            chunks.append("".join(re.findall(r"<w:t[^>]*>(.*?)</w:t>", xml, flags=re.S)))
    text = "".join(chunks)
    return (
        text.replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", '"')
        .replace("&apos;", "'")
    )


def replace_split_tokens(xml, values):
    def paragraph(match):
        block = match.group(0)
        texts = re.findall(r"(<w:t\b[^>]*>)(.*?)(</w:t>)", block, flags=re.S)
        if not texts:
            return block
        joined = "".join(
            text.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", '"').replace("&apos;", "'")
            for _, text, _ in texts
        )
        updated = TOKEN.sub(lambda hit: str(values.get(hit.group(1), hit.group(0))), joined)
        if updated == joined:
            return block
        first = True

        def rewrite(hit):
            nonlocal first
            if first:
                first = False
                return hit.group(1) + xml_text(updated) + hit.group(3)
            return hit.group(1) + hit.group(3)

        return re.sub(r"(<w:t\b[^>]*>)(.*?)(</w:t>)", rewrite, block, flags=re.S)

    return re.sub(r"<w:p\b[^>]*>.*?</w:p>", paragraph, xml, flags=re.S)


def merge_docx(data, values):
    source = BytesIO(data)
    output = BytesIO()
    with zipfile.ZipFile(source) as incoming, zipfile.ZipFile(output, "w") as outgoing:
        for info in incoming.infolist():
            payload = incoming.read(info.filename)
            if info.filename.startswith("word/") and info.filename.endswith(".xml"):
                xml = payload.decode("utf-8")
                for name, value in values.items():
                    xml = xml.replace("{" + name + "}", xml_text(value))
                if TOKEN.search(xml):
                    xml = replace_split_tokens(xml, values)
                payload = xml.encode("utf-8")
            outgoing.writestr(info, payload)
    return output.getvalue()


def convert_pdf(docx_path, pdf_path):
    try:
        from word2pdf import convert
    except ImportError as error:
        raise RuntimeError("word2pdf is not installed.") from error
    convert(str(docx_path), str(pdf_path))
    if not pdf_path.exists() or pdf_path.stat().st_size == 0:
        raise RuntimeError("PDF conversion did not produce a file.")


def known_names(dlo):
    variables, _ = read_dictionary(dlo)
    return {item["name"] for item in variables}


def unknown_tokens(dlo, text):
    known = known_names(dlo)
    return [name for name in tokens_in(text) if name not in known]


def used_by_templates(catalog, dlo, name):
    token = "{" + name + "}"
    for template in catalog["templates"]:
        if template.get("dlo") != dlo:
            continue
        for version in template.get("versions") or []:
            blob = " ".join([
                version.get("subject") or "",
                version.get("body") or "",
                version.get("signature") or "",
                " ".join(version.get("variables") or []),
            ])
            if token in blob or name in (version.get("variables") or []):
                return True
    return False


def find_template(catalog, template_id):
    for template in catalog["templates"]:
        if template.get("id") == template_id:
            return template
    return None


def current_version(template):
    versions = template.get("versions") or []
    active = next((item for item in versions if item.get("status") == "ACTIVE"), None)
    if active:
        return active
    return max(versions, key=lambda item: item.get("version") or 0) if versions else None


def keep_one_version(template, version):
    version["version"] = 1
    template["versions"] = [version]


def find_version(catalog, version_id):
    for template in catalog["templates"]:
        for version in template.get("versions") or []:
            if version.get("id") == version_id:
                return template, version
    return None, None


def set_status(catalog, version_id, status):
    if status not in ("ACTIVE", "DRAFT"):
        raise ValueError("Status must be ACTIVE or DRAFT.")
    template, version = find_version(catalog, version_id)
    if not version:
        raise ValueError("Template not found.")
    if status == "ACTIVE":
        for item in template["versions"]:
            item["status"] = "ACTIVE" if item["id"] == version_id else "DRAFT"
    else:
        version["status"] = "DRAFT"
    return template


def seed():
    ensure_dirs()
    catalog = read_catalog()
    changed = False
    for dlo, code in SEED_DLOS.items():
        read_dictionary(dlo)
        if any(item.get("dlo") == dlo and item.get("kind") == "email" for item in catalog["templates"]):
            continue
        email_id = str(uuid.uuid4())
        letter_id = str(uuid.uuid4())
        letter_version = str(uuid.uuid4())
        letter_name = f"{letter_version}.docx"
        (ROOT / "letters" / letter_name).write_bytes(docx_bytes([
            "{dlo_name}",
            "{dlo_addr}",
            "Tel: {dlo_phone}",
            "",
            "{letter_date}",
            "",
            "{applicant_name}",
            "{applicant_addr}",
            "",
            "Case {case_id}",
            "Waiver {waiver_no}",
            "Lot: {lot_description}",
            "Fee: {fee_amount}",
            "",
            "This letter is merged from the active DLO Word template.",
        ]))
        catalog["templates"].extend([
            {
                "id": email_id,
                "kind": "email",
                "code": f"{code}-ACK-EN",
                "title": f"{dlo} acknowledgement email",
                "dlo": dlo,
                "language": "EN",
                "versions": [{
                    "id": str(uuid.uuid4()),
                    "version": 1,
                    "status": "ACTIVE",
                    "subject": "Waiver case {case_id}",
                    "body": "Dear {applicant_name},\n\nThis message concerns case {case_id} for {lot_description}.\nCorrespondence address: {applicant_addr}.\nFee amount: {fee_amount}.",
                    "signature": "{dlo_name}\n{dlo_addr}\nTel: {dlo_phone}",
                    "note": "Seeded active email template",
                    "createdAt": now(),
                }],
            },
            {
                "id": letter_id,
                "kind": "letter",
                "code": f"{code}-OFFER-EN",
                "title": f"{dlo} offer letter",
                "dlo": dlo,
                "language": "EN",
                "versions": [{
                    "id": letter_version,
                    "version": 1,
                    "status": "ACTIVE",
                    "file": letter_name,
                    "variables": tokens_in(docx_plain((ROOT / "letters" / letter_name).read_bytes())),
                    "note": "Seeded active Word template",
                    "createdAt": now(),
                }],
            },
        ])
        changed = True
    if changed or not catalog_path().exists():
        write_catalog(catalog)


def public_template(template):
    versions = []
    for version in template.get("versions") or []:
        item = {key: version.get(key) for key in ("id", "version", "status", "note", "createdAt", "subject", "body", "signature", "variables")}
        versions.append(item)
    return {
        "id": template["id"],
        "kind": template["kind"],
        "code": template["code"],
        "title": template["title"],
        "dlo": template["dlo"],
        "language": template["language"],
        "versions": versions,
    }


def read_json(handler):
    size = int(handler.headers.get("Content-Length") or 0)
    if size <= 0 or size > MAX_JSON:
        raise ValueError("Invalid request size.")
    data = json.loads(handler.rfile.read(size).decode("utf-8"))
    if not isinstance(data, dict):
        raise ValueError("Expected a JSON object.")
    return data


def read_multipart(handler):
    size = int(handler.headers.get("Content-Length") or 0)
    if size <= 0 or size > MAX_DOCX + 64 * 1024:
        raise ValueError("Upload a .docx file of up to 8 MB.")
    content_type = handler.headers.get("Content-Type") or ""
    if not content_type.startswith("multipart/form-data"):
        raise ValueError("Upload the Word template as multipart form data.")
    raw = handler.rfile.read(size)
    message = BytesParser(policy=default).parsebytes(
        b"Content-Type: " + content_type.encode("utf-8") + b"\r\nMIME-Version: 1.0\r\n\r\n" + raw
    )
    fields = {}
    for part in message.iter_parts():
        name = part.get_param("name", header="content-disposition")
        if not name:
            continue
        payload = part.get_payload(decode=True) or b""
        filename = part.get_filename()
        fields[name] = {"filename": filename, "data": payload} if filename else payload.decode("utf-8")
    return fields


def reply_json(handler, status, value):
    body = json.dumps(value).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json")
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def reply_file(handler, data, content_type, filename):
    handler.send_response(200)
    handler.send_header("Content-Type", content_type)
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Content-Disposition", f'attachment; filename="{filename}"')
    handler.send_header("Content-Length", str(len(data)))
    handler.end_headers()
    handler.wfile.write(data)


def merged_download_name(values, ext):
    case_id = re.sub(r'[\\/:*?"<>|]+', "-", str((values or {}).get("case_id") or "case")).strip() or "case"
    letter_date = str((values or {}).get("letter_date") or "").strip()
    date = re.sub(r'[\\/:*?"<>|]+', "-", letter_date) if letter_date and letter_date != "—" else datetime.now().strftime("%d-%m-%Y")
    return f"{case_id} ({date}).{ext}"


def stored_download_name(merge_id, ext):
    path = ROOT / "merged" / f"{merge_id}.name"
    if path.exists():
        stem = path.read_text(encoding="utf-8").strip()
        if stem:
            return f"{stem}.{ext}"
    return f"merged-letter.{ext}"


def clean_text(value, limit, label, required=True):
    text = str(value or "").strip()
    if required and not text:
        raise ValueError(f"Enter {label}.")
    if len(text) > limit:
        raise ValueError(f"{label} is too long.")
    return text


def save_letter_file(data, dlo):
    if not data or data[:2] != b"PK":
        raise ValueError("Upload a Word .docx template.")
    try:
        plain = docx_plain(data)
    except (zipfile.BadZipFile, KeyError, UnicodeDecodeError) as error:
        raise ValueError("Upload a valid Word .docx template.") from error
    unknown = unknown_tokens(dlo, plain)
    if unknown:
        raise ValueError("Unknown variables: " + ", ".join("{" + name + "}" for name in unknown))
    version_id = str(uuid.uuid4())
    filename = version_id + ".docx"
    (ROOT / "letters" / filename).write_bytes(data)
    return version_id, filename, tokens_in(plain)


def handle(handler):
    try:
        with LOCK:
            seed()
            parsed = urlparse(handler.path)
            path = unquote(parsed.path)
            query = parse_qs(parsed.query)
            parts = [part for part in path.split("/") if part]
            if handler.command == "GET" and path == "/api/templates/state":
                dlo = dlo_name((query.get("dlo") or [""])[0])
                variables, xml = read_dictionary(dlo)
                catalog = read_catalog()
                reply_json(handler, 200, {
                    "dlo": dlo,
                    "variables": variables,
                    "dictionaryXml": xml,
                    "sourceFields": [{"key": key, "label": label} for key, label in SOURCE_FIELDS],
                    "templates": [public_template(item) for item in catalog["templates"] if item.get("dlo") == dlo],
                })
                return
            if handler.command == "GET" and path == "/api/templates/dictionary.xml":
                dlo = dlo_name((query.get("dlo") or [""])[0])
                _, xml = read_dictionary(dlo)
                reply_file(handler, xml.encode("utf-8"), "application/xml", quote(dlo, safe="") + "-variables.xml")
                return
            if handler.command == "GET" and len(parts) == 5 and parts[:3] == ["api", "templates", "letter"] and parts[4] == "docx":
                version_id = parts[3]
                if not ID.fullmatch(version_id):
                    raise ValueError("Template version not found.")
                catalog = read_catalog()
                template, version = find_version(catalog, version_id)
                if not version or template.get("kind") != "letter":
                    raise ValueError("Template version not found.")
                data = (ROOT / "letters" / version["file"]).read_bytes()
                reply_file(
                    handler,
                    data,
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    f"{template['code']}.docx",
                )
                return
            if handler.command == "GET" and len(parts) == 5 and parts[:3] == ["api", "templates", "merged"] and parts[4] in ("pdf", "docx"):
                merge_id = parts[3]
                kind = parts[4]
                if not ID.fullmatch(merge_id):
                    raise ValueError("Merged file not found.")
                path_file = ROOT / "merged" / f"{merge_id}.{kind}"
                if not path_file.exists():
                    raise ValueError("Merged file not found.")
                content_type = "application/pdf" if kind == "pdf" else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                disposition_name = stored_download_name(merge_id, kind)
                data = path_file.read_bytes()
                if kind == "pdf":
                    handler.send_response(200)
                    handler.send_header("Content-Type", content_type)
                    handler.send_header("Cache-Control", "no-store")
                    handler.send_header("Content-Disposition", f'inline; filename="{disposition_name}"')
                    handler.send_header("Content-Length", str(len(data)))
                    handler.end_headers()
                    handler.wfile.write(data)
                    return
                reply_file(handler, data, content_type, disposition_name)
                return
            if handler.command == "PUT" and path == "/api/templates/dictionary":
                data = read_json(handler)
                dlo = dlo_name(data.get("dlo"))
                incoming = data.get("variables")
                if not isinstance(incoming, list) or not incoming:
                    raise ValueError("Keep at least one variable in the dictionary.")
                catalog = read_catalog()
                previous, _ = read_dictionary(dlo)
                previous_names = {item["name"] for item in previous}
                cleaned = []
                seen = set()
                sources = {key for key, _ in SOURCE_FIELDS}
                for item in incoming:
                    if not isinstance(item, dict):
                        raise ValueError("Each variable needs a name, label and mapping.")
                    name = clean_text(item.get("name"), 41, "a variable name").lower()
                    if not NAME.fullmatch(name) or name in seen:
                        raise ValueError("Use a unique variable name with lowercase letters, numbers and underscores.")
                    maps = clean_text(item.get("mapsTo"), 40, "a mapping")
                    if maps not in sources:
                        raise ValueError("Map each variable to a case or DLO field.")
                    cleaned.append({
                        "name": name,
                        "label": clean_text(item.get("label"), 80, "a label"),
                        "mapsTo": maps,
                        "description": clean_text(item.get("description"), 200, "a description", required=False),
                    })
                    seen.add(name)
                for name in previous_names - seen:
                    if used_by_templates(catalog, dlo, name):
                        raise ValueError("{" + name + "} is used by a template and cannot be deleted.")
                xml = write_dictionary(dlo, cleaned)
                reply_json(handler, 200, {"ok": True, "variables": cleaned, "dictionaryXml": xml})
                return
            if handler.command == "POST" and path == "/api/templates/email":
                data = read_json(handler)
                dlo = dlo_name(data.get("dlo"))
                subject = clean_text(data.get("subject"), 200, "an email subject")
                body = clean_text(data.get("body"), 8000, "an email body")
                signature = clean_text(data.get("signature"), 2000, "an email signature")
                unknown = unknown_tokens(dlo, "\n".join([subject, body, signature]))
                if unknown:
                    raise ValueError("Unknown variables: " + ", ".join("{" + name + "}" for name in unknown))
                catalog = read_catalog()
                template_id = str(data.get("templateId") or "")
                if template_id:
                    template = find_template(catalog, template_id)
                    if not template or template.get("kind") != "email" or template.get("dlo") != dlo:
                        raise ValueError("Email template not found.")
                    version = current_version(template)
                    if not version:
                        version = {"id": str(uuid.uuid4()), "version": 1, "status": "DRAFT"}
                    version.update({
                        "subject": subject,
                        "body": body,
                        "signature": signature,
                        "note": clean_text(data.get("note"), 200, "a note", required=False) or version.get("note") or "Template updated",
                        "createdAt": now(),
                    })
                    keep_one_version(template, version)
                else:
                    code = clean_text(data.get("code"), 40, "a template code").upper()
                    if any(item.get("dlo") == dlo and item.get("code") == code for item in catalog["templates"]):
                        raise ValueError("That template code is already used in this DLO.")
                    template = {
                        "id": str(uuid.uuid4()),
                        "kind": "email",
                        "code": code,
                        "title": clean_text(data.get("title"), 120, "a template title"),
                        "dlo": dlo,
                        "language": "ZH-HK" if data.get("language") == "ZH-HK" else "EN",
                        "versions": [{
                            "id": str(uuid.uuid4()),
                            "version": 1,
                            "status": "DRAFT",
                            "subject": subject,
                            "body": body,
                            "signature": signature,
                            "note": clean_text(data.get("note"), 200, "a note", required=False) or "Saved as Draft",
                            "createdAt": now(),
                        }],
                    }
                    catalog["templates"].append(template)
                write_catalog(catalog)
                reply_json(handler, 200, {"ok": True, "template": public_template(template)})
                return
            if handler.command == "POST" and path == "/api/templates/letter":
                fields = read_multipart(handler)
                upload = fields.get("file")
                if not isinstance(upload, dict):
                    raise ValueError("Choose a Word .docx file.")
                filename = str(upload.get("filename") or "")
                if not filename.lower().endswith(".docx"):
                    raise ValueError("Letter templates must be uploaded as .docx.")
                catalog = read_catalog()
                template_id = str(fields.get("templateId") or "")
                if template_id:
                    template = find_template(catalog, template_id)
                    if not template or template.get("kind") != "letter":
                        raise ValueError("Letter template not found.")
                    dlo = template["dlo"]
                    version = current_version(template)
                    version_id, stored, variables = save_letter_file(upload.get("data") or b"", dlo)
                    if not version:
                        version = {"id": version_id, "version": 1, "status": "DRAFT"}
                    version.update({
                        "id": version.get("id") or version_id,
                        "file": stored,
                        "variables": variables,
                        "note": clean_text(fields.get("note"), 200, "a note", required=False) or version.get("note") or "Template updated",
                        "createdAt": now(),
                    })
                    keep_one_version(template, version)
                else:
                    dlo = dlo_name(fields.get("dlo"))
                    code = clean_text(fields.get("code"), 40, "a template code").upper()
                    if any(item.get("dlo") == dlo and item.get("code") == code for item in catalog["templates"]):
                        raise ValueError("That template code is already used in this DLO.")
                    version_id, stored, variables = save_letter_file(upload.get("data") or b"", dlo)
                    template = {
                        "id": str(uuid.uuid4()),
                        "kind": "letter",
                        "code": code,
                        "title": clean_text(fields.get("title"), 120, "a template title"),
                        "dlo": dlo,
                        "language": "ZH-HK" if fields.get("language") == "ZH-HK" else "EN",
                        "versions": [{
                            "id": version_id,
                            "version": 1,
                            "status": "DRAFT",
                            "file": stored,
                            "variables": variables,
                            "note": clean_text(fields.get("note"), 200, "a note", required=False) or "Uploaded as Draft",
                            "createdAt": now(),
                        }],
                    }
                    catalog["templates"].append(template)
                write_catalog(catalog)
                reply_json(handler, 200, {"ok": True, "template": public_template(template)})
                return
            if handler.command == "POST" and path == "/api/templates/status":
                data = read_json(handler)
                catalog = read_catalog()
                template = set_status(catalog, str(data.get("versionId") or ""), str(data.get("status") or ""))
                write_catalog(catalog)
                reply_json(handler, 200, {"ok": True, "template": public_template(template)})
                return
            if handler.command == "POST" and path == "/api/templates/merge":
                data = read_json(handler)
                catalog = read_catalog()
                template, version = find_version(catalog, str(data.get("versionId") or ""))
                if not version or template.get("kind") != "letter" or version.get("status") != "ACTIVE":
                    raise ValueError("Select an active letter template.")
                values = data.get("values")
                if not isinstance(values, dict):
                    raise ValueError("Case values are required for merge.")
                dictionary, _ = read_dictionary(template["dlo"])
                merged_values = {}
                for item in dictionary:
                    source = item["mapsTo"]
                    merged_values[item["name"]] = str(values.get(source, values.get(item["name"], "")) or "")
                source = (ROOT / "letters" / version["file"]).read_bytes()
                merged = merge_docx(source, merged_values)
                merge_id = str(uuid.uuid4())
                docx_path = ROOT / "merged" / f"{merge_id}.docx"
                pdf_path = ROOT / "merged" / f"{merge_id}.pdf"
                docx_path.write_bytes(merged)
                convert_pdf(docx_path, pdf_path)
                download_name = merged_download_name(values, "pdf")
                (ROOT / "merged" / f"{merge_id}.name").write_text(download_name[:-4], encoding="utf-8")
                reply_json(handler, 200, {
                    "ok": True,
                    "mergeId": merge_id,
                    "pdf": f"/api/templates/merged/{merge_id}/pdf",
                    "docx": f"/api/templates/merged/{merge_id}/docx",
                })
                return
            reply_json(handler, 404, {"error": "Not found"})
    except ValueError as error:
        reply_json(handler, 400, {"error": str(error)})
    except RuntimeError as error:
        reply_json(handler, 503, {"error": str(error)})
    except Exception:
        reply_json(handler, 500, {"error": "Template service is unavailable."})
