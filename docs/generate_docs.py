#!/usr/bin/env python3
"""Generate Word and PDF documentation from markdown source."""

from __future__ import annotations

import re
import sys
from pathlib import Path

DOCS_DIR = Path(__file__).resolve().parent
MD_FILE = DOCS_DIR / "documentation-memoire.md"
DOCX_FILE = DOCS_DIR / "documentation-memoire.docx"
PDF_FILE = DOCS_DIR / "documentation-memoire.pdf"


def generate_docx_with_pypandoc() -> bool:
    try:
        import pypandoc
    except ImportError:
        return False

    try:
        pypandoc.convert_file(
            str(MD_FILE),
            "docx",
            outputfile=str(DOCX_FILE),
            extra_args=["--standalone"],
        )
        return DOCX_FILE.exists()
    except Exception as exc:
        print(f"pypandoc docx failed: {exc}", file=sys.stderr)
        return False


def generate_docx_manual() -> bool:
    from docx import Document
    from docx.shared import Pt, Inches
    from docx.enum.text import WD_PARAGRAPH_ALIGNMENT

    text = MD_FILE.read_text(encoding="utf-8")
    doc = Document()

    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(11)

    in_code = False
    code_lines: list[str] = []

    def flush_code():
        nonlocal code_lines
        if not code_lines:
            return
        p = doc.add_paragraph()
        run = p.add_run("\n".join(code_lines))
        run.font.name = "Consolas"
        run.font.size = Pt(9)
        code_lines = []

    for raw_line in text.splitlines():
        line = raw_line.rstrip()

        if line.startswith("```"):
            if in_code:
                flush_code()
                in_code = False
            else:
                in_code = True
            continue

        if in_code:
            code_lines.append(line)
            continue

        if line.startswith("# "):
            doc.add_heading(line[2:].strip(), level=0)
        elif line.startswith("## "):
            doc.add_heading(line[3:].strip(), level=1)
        elif line.startswith("### "):
            doc.add_heading(line[4:].strip(), level=2)
        elif line.startswith("#### "):
            doc.add_heading(line[5:].strip(), level=3)
        elif line.startswith("|") and "|" in line[1:]:
            # Simple table row — collect consecutive table lines
            cells = [c.strip() for c in line.strip("|").split("|")]
            if all(set(c) <= {"-", ":", " "} for c in cells):
                continue  # separator row
            if not hasattr(generate_docx_manual, "_table_rows"):
                generate_docx_manual._table_rows = []  # type: ignore
            generate_docx_manual._table_rows.append(cells)  # type: ignore
            # Peek handled below by flushing on non-table line
        elif line.startswith("- "):
            doc.add_paragraph(line[2:].strip(), style="List Bullet")
        elif line.startswith("> "):
            p = doc.add_paragraph(line[2:].strip())
            p.paragraph_format.left_indent = Inches(0.5)
        elif re.match(r"^\d+\.\s", line):
            doc.add_paragraph(re.sub(r"^\d+\.\s", "", line).strip(), style="List Number")
        elif line.strip() == "---":
            doc.add_paragraph("")
        elif line.strip() == "":
            # Flush pending table
            rows = getattr(generate_docx_manual, "_table_rows", [])
            if rows:
                table = doc.add_table(rows=len(rows), cols=len(rows[0]))
                table.style = "Table Grid"
                for ri, row in enumerate(rows):
                    for ci, cell in enumerate(row):
                        table.rows[ri].cells[ci].text = cell
                generate_docx_manual._table_rows = []  # type: ignore
            doc.add_paragraph("")
        else:
            rows = getattr(generate_docx_manual, "_table_rows", [])
            if rows:
                table = doc.add_table(rows=len(rows), cols=len(rows[0]))
                table.style = "Table Grid"
                for ri, row in enumerate(rows):
                    for ci, cell in enumerate(row):
                        table.rows[ri].cells[ci].text = cell
                generate_docx_manual._table_rows = []  # type: ignore
            # Bold markdown **text**
            p = doc.add_paragraph()
            parts = re.split(r"(\*\*[^*]+\*\*)", line)
            for part in parts:
                if part.startswith("**") and part.endswith("**"):
                    run = p.add_run(part[2:-2])
                    run.bold = True
                else:
                    p.add_run(part)

    rows = getattr(generate_docx_manual, "_table_rows", [])
    if rows:
        table = doc.add_table(rows=len(rows), cols=len(rows[0]))
        table.style = "Table Grid"
        for ri, row in enumerate(rows):
            for ci, cell in enumerate(row):
                table.rows[ri].cells[ci].text = cell

    flush_code()
    doc.save(str(DOCX_FILE))
    return DOCX_FILE.exists()


def generate_pdf_from_docx() -> bool:
    # Method 1: docx2pdf (requires Microsoft Word on Windows)
    try:
        from docx2pdf import convert

        convert(str(DOCX_FILE), str(PDF_FILE))
        if PDF_FILE.exists() and PDF_FILE.stat().st_size > 0:
            return True
    except Exception as exc:
        print(f"docx2pdf failed: {exc}", file=sys.stderr)

    # Method 2: pypandoc direct to pdf (needs LaTeX or wkhtmltopdf)
    try:
        import pypandoc

        pypandoc.convert_file(
            str(MD_FILE),
            "pdf",
            outputfile=str(PDF_FILE),
            extra_args=["--pdf-engine=pdflatex"],
        )
        return PDF_FILE.exists()
    except Exception as exc:
        print(f"pypandoc pdf failed: {exc}", file=sys.stderr)

    # Method 3: reportlab fallback
    try:
        return generate_pdf_reportlab()
    except Exception as exc:
        print(f"reportlab pdf failed: {exc}", file=sys.stderr)
        return False


def generate_pdf_reportlab() -> bool:
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import cm
    from reportlab.platypus import (
        HRFlowable,
        Paragraph,
        Preformatted,
        SimpleDocTemplate,
        Spacer,
        Table,
        TableStyle,
    )

    text = MD_FILE.read_text(encoding="utf-8")
    doc = SimpleDocTemplate(
        str(PDF_FILE),
        pagesize=A4,
        rightMargin=2 * cm,
        leftMargin=2 * cm,
        topMargin=2 * cm,
        bottomMargin=2 * cm,
    )

    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name="H0", parent=styles["Heading1"], fontSize=18, spaceAfter=12, alignment=TA_CENTER))
    styles.add(ParagraphStyle(name="H1", parent=styles["Heading1"], fontSize=14, spaceBefore=14, spaceAfter=8))
    styles.add(ParagraphStyle(name="H2", parent=styles["Heading2"], fontSize=12, spaceBefore=10, spaceAfter=6))
    styles.add(ParagraphStyle(name="H3", parent=styles["Heading3"], fontSize=11, spaceBefore=8, spaceAfter=4))
    styles.add(ParagraphStyle(name="Body", parent=styles["Normal"], fontSize=10, leading=14, alignment=TA_JUSTIFY))
    styles.add(ParagraphStyle(name="Quote", parent=styles["Normal"], fontSize=10, leftIndent=20, textColor=colors.grey))
    styles.add(ParagraphStyle(name="Code", parent=styles["Code"], fontSize=8, leading=10))

    story = []
    in_code = False
    code_lines: list[str] = []
    table_rows: list[list[str]] = []

    def esc(s: str) -> str:
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

    def bold_inline(s: str) -> str:
        return re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", esc(s))

    def flush_table():
        nonlocal table_rows
        if not table_rows:
            return
        data = [[Paragraph(bold_inline(c), styles["Body"]) for c in row] for row in table_rows]
        t = Table(data, repeatRows=1)
        t.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E8EEF4")),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("FONTSIZE", (0, 0), (-1, -1), 9),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                    ("TOPPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(t)
        story.append(Spacer(1, 8))
        table_rows = []

    def flush_code():
        nonlocal code_lines
        if code_lines:
            story.append(Preformatted("\n".join(code_lines), styles["Code"]))
            story.append(Spacer(1, 6))
            code_lines = []

    for raw_line in text.splitlines():
        line = raw_line.rstrip()

        if line.startswith("```"):
            if in_code:
                flush_code()
                in_code = False
            else:
                in_code = True
            continue

        if in_code:
            code_lines.append(line)
            continue

        if line.startswith("|") and "|" in line[1:]:
            cells = [c.strip() for c in line.strip("|").split("|")]
            if all(set(c) <= {"-", ":", " "} for c in cells):
                continue
            table_rows.append(cells)
            continue
        else:
            flush_table()

        if line.startswith("# "):
            story.append(Paragraph(bold_inline(line[2:]), styles["H0"]))
        elif line.startswith("## "):
            story.append(Paragraph(bold_inline(line[3:]), styles["H1"]))
        elif line.startswith("### "):
            story.append(Paragraph(bold_inline(line[4:]), styles["H2"]))
        elif line.startswith("#### "):
            story.append(Paragraph(bold_inline(line[5:]), styles["H3"]))
        elif line.startswith("- "):
            story.append(Paragraph(f"• {bold_inline(line[2:])}", styles["Body"]))
        elif line.startswith("> "):
            story.append(Paragraph(bold_inline(line[2:]), styles["Quote"]))
        elif re.match(r"^\d+\.\s", line):
            story.append(Paragraph(bold_inline(re.sub(r"^\d+\.\s", "", line)), styles["Body"]))
        elif line.strip() == "---":
            story.append(HRFlowable(width="100%", thickness=0.5, color=colors.lightgrey))
            story.append(Spacer(1, 6))
        elif line.strip():
            story.append(Paragraph(bold_inline(line), styles["Body"]))
            story.append(Spacer(1, 4))

    flush_table()
    flush_code()
    doc.build(story)
    return PDF_FILE.exists() and PDF_FILE.stat().st_size > 0


def main() -> int:
    if not MD_FILE.exists():
        print(f"Missing source: {MD_FILE}", file=sys.stderr)
        return 1

    print(f"Source: {MD_FILE}")

    docx_ok = generate_docx_with_pypandoc()
    if not docx_ok:
        print("Generating DOCX with python-docx fallback...")
        try:
            docx_ok = generate_docx_manual()
        except ImportError:
            print("Install: pip install python-docx", file=sys.stderr)
            return 1

    if docx_ok:
        print(f"Created: {DOCX_FILE}")
    else:
        print("Failed to create DOCX", file=sys.stderr)
        return 1

    print("Generating PDF...")
    pdf_ok = generate_pdf_from_docx()
    if pdf_ok:
        print(f"Created: {PDF_FILE}")
    else:
        print("PDF generation failed — DOCX is available.", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
