"""Genera el DOCX base del manual GP5-STUDIO V1 desde json/manual_v1.json.

Uso:
    python build_manual_pdf.py <manual.json> <salida.docx>

El DOCX se convierte después a PDF (por ejemplo con LibreOffice o la herramienta
de conversión de Office del entorno). El contenido y la estructura salen de la
misma fuente JSON que usa la ventana de Ayuda de la aplicación.
"""
from __future__ import annotations

import json
import os
import re
import sys

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_ALIGN_VERTICAL, WD_ROW_HEIGHT_RULE, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_LINE_SPACING, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

CONTENT_WIDTH_CM = 17.0
DARK = "0F172A"
BODY = "263238"
TEAL = "0F766E"
TEAL_LIGHT = "5EEAD4"
GRAY = "64748B"
LINE = "D9E2E8"
WHITE = "FFFFFF"
COVER = "0B1218"


def rgb(hex_color: str) -> RGBColor:
    return RGBColor.from_string(hex_color)


def set_cell_shading(cell, fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def set_cell_margins(cell, top=80, start=110, bottom=80, end=110) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_mar = OxmlElement("w:tcMar")
    for side, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = OxmlElement(f"w:{side}")
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")
        tc_mar.append(node)
    tc_pr.append(tc_mar)


def set_table_borders(table, color: str = LINE, size: str = "4") -> None:
    table_pr = table._tbl.tblPr
    borders = table_pr.find(qn("w:tblBorders"))
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        table_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        node = borders.find(qn(f"w:{edge}"))
        if node is None:
            node = OxmlElement(f"w:{edge}")
            borders.append(node)
        node.set(qn("w:val"), "single")
        node.set(qn("w:sz"), size)
        node.set(qn("w:space"), "0")
        node.set(qn("w:color"), color)


def set_table_header(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    header = OxmlElement("w:tblHeader")
    header.set(qn("w:val"), "true")
    tr_pr.append(header)


def prevent_row_split(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    split = OxmlElement("w:cantSplit")
    split.set(qn("w:val"), "true")
    tr_pr.append(split)


def set_paragraph_bottom_border(paragraph, color: str = TEAL, size: str = "10") -> None:
    p_pr = paragraph._p.get_or_add_pPr()
    borders = p_pr.find(qn("w:pBdr"))
    if borders is None:
        borders = OxmlElement("w:pBdr")
        p_pr.append(borders)
    bottom = borders.find(qn("w:bottom"))
    if bottom is None:
        bottom = OxmlElement("w:bottom")
        borders.append(bottom)
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), size)
    bottom.set(qn("w:space"), "3")
    bottom.set(qn("w:color"), color)


def add_page_number(paragraph) -> None:
    field = OxmlElement("w:fldSimple")
    field.set(qn("w:instr"), " PAGE ")
    run = OxmlElement("w:r")
    text = OxmlElement("w:t")
    text.text = "1"
    run.append(text)
    field.append(run)
    paragraph._p.append(field)


def add_inline_runs(paragraph, text: str, base_size: float = 10.5, base_color: str = BODY, bold: bool = False) -> None:
    """Añade texto con **negrita** y `código` como runs de Word."""
    pattern = re.compile(r"`([^`]+)`|\*\*([^*]+)\*\*")
    cursor = 0
    for match in pattern.finditer(text):
        if match.start() > cursor:
            run = paragraph.add_run(text[cursor:match.start()])
            run.font.size = Pt(base_size)
            run.font.color.rgb = rgb(base_color)
            run.bold = bold
        if match.group(1) is not None:
            run = paragraph.add_run(match.group(1))
            run.font.name = "Consolas"
            run._element.rPr.rFonts.set(qn("w:eastAsia"), "Consolas")
            run.font.size = Pt(base_size - 0.8)
            run.font.color.rgb = rgb(TEAL)
            run.bold = False
        else:
            run = paragraph.add_run(match.group(2))
            run.font.size = Pt(base_size)
            run.font.color.rgb = rgb(base_color)
            run.bold = True
        cursor = match.end()
    if cursor < len(text):
        run = paragraph.add_run(text[cursor:])
        run.font.size = Pt(base_size)
        run.font.color.rgb = rgb(base_color)
        run.bold = bold


def configure_document(document: Document) -> None:
    section = document.sections[0]
    section.page_width = Cm(21.0)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(1.8)
    section.bottom_margin = Cm(1.7)
    section.left_margin = Cm(2.0)
    section.right_margin = Cm(2.0)
    section.header_distance = Cm(0.8)
    section.footer_distance = Cm(0.8)
    section.different_first_page_header_footer = True

    normal = document.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(10.5)
    normal.font.color.rgb = rgb(BODY)
    normal.paragraph_format.space_after = Pt(5)
    normal.paragraph_format.line_spacing = 1.12

    heading1 = document.styles["Heading 1"]
    heading1.font.name = "Calibri"
    heading1.font.size = Pt(18)
    heading1.font.bold = True
    heading1.font.color.rgb = rgb(TEAL)
    heading1.paragraph_format.space_before = Pt(16)
    heading1.paragraph_format.space_after = Pt(7)
    heading1.paragraph_format.keep_with_next = True

    heading2 = document.styles["Heading 2"]
    heading2.font.name = "Calibri"
    heading2.font.size = Pt(12)
    heading2.font.bold = True
    heading2.font.color.rgb = rgb(TEAL)
    heading2.paragraph_format.space_before = Pt(10)
    heading2.paragraph_format.space_after = Pt(3)
    heading2.paragraph_format.keep_with_next = True


def add_header_footer(section, manual) -> None:
    header = section.header
    hp = header.paragraphs[0]
    hp.text = ""
    hp.alignment = WD_ALIGN_PARAGRAPH.LEFT
    run = hp.add_run(f"{manual.get('brand', '')}  ·  {manual.get('title', '')}  ·  {manual.get('subtitle', '')}")
    run.font.name = "Calibri"
    run.font.size = Pt(8.5)
    run.font.color.rgb = rgb(GRAY)
    set_paragraph_bottom_border(hp, LINE, "4")

    footer = section.footer
    fp = footer.paragraphs[0]
    fp.text = ""
    fp.paragraph_format.tab_stops.add_tab_stop(Cm(CONTENT_WIDTH_CM), WD_TAB_ALIGNMENT.RIGHT)
    left = fp.add_run(f"© 2026 {manual.get('brand', '')}  ·  Todos los derechos reservados.")
    left.font.name = "Calibri"
    left.font.size = Pt(8.5)
    left.font.color.rgb = rgb(GRAY)
    fp.add_run("\t")
    add_page_number(fp)
    for run in fp.runs:
        run.font.name = "Calibri"
        run.font.size = Pt(8.5)
        run.font.color.rgb = rgb(GRAY)

    # Carátula sin cabecera ni pie repetidos: el pie y la marca están en la portada.
    first_header = section.first_page_header
    first_header.paragraphs[0].text = ""
    first_footer = section.first_page_footer
    first_footer.paragraphs[0].text = ""


def add_cover(document: Document, manual) -> None:
    table = document.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    table.columns[0].width = Cm(CONTENT_WIDTH_CM)
    cell = table.cell(0, 0)
    cell.width = Cm(CONTENT_WIDTH_CM)
    set_cell_shading(cell, COVER)
    set_cell_margins(cell, 420, 520, 420, 520)
    row = table.rows[0]
    row.height = Cm(12.6)
    row.height_rule = WD_ROW_HEIGHT_RULE.EXACTLY
    cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER

    brand = cell.paragraphs[0]
    brand.paragraph_format.space_after = Pt(6)
    run = brand.add_run(manual.get("brand", ""))
    run.font.name = "Calibri"
    run.font.size = Pt(11)
    run.font.bold = True
    run.font.color.rgb = rgb(TEAL_LIGHT)

    title = cell.add_paragraph()
    title.paragraph_format.space_before = Pt(4)
    title.paragraph_format.space_after = Pt(2)
    run = title.add_run(manual.get("title", ""))
    run.font.name = "Calibri"
    run.font.size = Pt(34)
    run.font.bold = True
    run.font.color.rgb = rgb(WHITE)

    subtitle = cell.add_paragraph()
    subtitle.paragraph_format.space_after = Pt(14)
    run = subtitle.add_run(manual.get("subtitle", ""))
    run.font.name = "Calibri"
    run.font.size = Pt(16)
    run.font.color.rgb = rgb("CBD5E1")

    tagline = cell.add_paragraph()
    tagline.paragraph_format.space_after = Pt(28)
    run = tagline.add_run(manual.get("tagline", ""))
    run.font.name = "Calibri"
    run.font.size = Pt(10.5)
    run.font.color.rgb = rgb("94A3B8")

    version = cell.add_paragraph()
    version.paragraph_format.space_after = Pt(0)
    run = version.add_run(manual.get("version", ""))
    run.font.name = "Consolas"
    run.font.size = Pt(9.5)
    run.font.color.rgb = rgb(TEAL_LIGHT)

    notice = document.add_paragraph()
    notice.paragraph_format.space_before = Pt(18)
    notice.paragraph_format.space_after = Pt(4)
    add_inline_runs(notice, manual.get("notice", ""), base_size=9.5, base_color=GRAY)

    copyright_p = document.add_paragraph()
    copyright_p.paragraph_format.space_before = Pt(2)
    add_inline_runs(copyright_p, manual.get("copyright", ""), base_size=9, base_color=GRAY)

    document.add_page_break()


def add_toc(document: Document, manual) -> None:
    title = document.add_paragraph()
    title.paragraph_format.space_after = Pt(10)
    run = title.add_run("Contenido")
    run.font.name = "Calibri"
    run.font.size = Pt(20)
    run.font.bold = True
    run.font.color.rgb = rgb(TEAL)
    set_paragraph_bottom_border(title, TEAL, "10")

    for section in manual.get("sections", []):
        p = document.add_paragraph()
        p.paragraph_format.left_indent = Cm(0.5)
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.line_spacing = 1.15
        run = p.add_run(section.get("title", ""))
        run.font.name = "Calibri"
        run.font.size = Pt(10.5)
        run.font.color.rgb = rgb(DARK)

    document.add_page_break()


def add_note(document: Document, block) -> None:
    table = document.add_table(rows=1, cols=1)
    table.autofit = False
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.columns[0].width = Cm(CONTENT_WIDTH_CM)
    cell = table.cell(0, 0)
    cell.width = Cm(CONTENT_WIDTH_CM)
    kind = block.get("kind", "info")
    if kind == "important":
        fill, accent = "FFF4E4", "B45309"
    else:
        fill, accent = "EAF8F5", TEAL
    set_cell_shading(cell, fill)
    set_cell_margins(cell, 130, 160, 130, 160)
    set_table_borders(table, "E7D2B4" if kind == "important" else "B8DDD6", "4")
    title = cell.paragraphs[0]
    title.paragraph_format.space_after = Pt(2)
    run = title.add_run(block.get("title", ""))
    run.font.name = "Calibri"
    run.font.size = Pt(9.5)
    run.font.bold = True
    run.font.color.rgb = rgb(accent)
    text = cell.add_paragraph()
    text.paragraph_format.space_after = Pt(0)
    add_inline_runs(text, block.get("text", ""), base_size=9.5, base_color=BODY)
    document.add_paragraph().paragraph_format.space_after = Pt(0)


def add_table(document: Document, block) -> None:
    headers = block.get("headers", [])
    rows = block.get("rows", [])
    if not headers:
        return
    table = document.add_table(rows=1 + len(rows), cols=len(headers))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    widths = block.get("widths")
    if not isinstance(widths, list) or len(widths) != len(headers) or not sum(widths):
        widths = [1] * len(headers)
    total = sum(widths)
    col_widths = [CONTENT_WIDTH_CM * width / total for width in widths]
    for index, width in enumerate(col_widths):
        table.columns[index].width = Cm(width)
    for row in table.rows:
        prevent_row_split(row)
        for index, cell in enumerate(row.cells):
            cell.width = Cm(col_widths[index])
    header_row = table.rows[0]
    set_table_header(header_row)
    for index, text in enumerate(headers):
        cell = header_row.cells[index]
        set_cell_shading(cell, TEAL)
        set_cell_margins(cell)
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        add_inline_runs(p, text, base_size=9, base_color=WHITE, bold=True)
    for row_index, values in enumerate(rows, start=1):
        for col_index, value in enumerate(values):
            cell = table.rows[row_index].cells[col_index]
            if row_index % 2 == 0:
                set_cell_shading(cell, "F3F8F7")
            set_cell_margins(cell)
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.05
            add_inline_runs(p, value, base_size=9, base_color=BODY)
    set_table_borders(table, LINE, "4")
    document.add_paragraph().paragraph_format.space_after = Pt(0)


def add_blocks(document: Document, blocks) -> None:
    for block in blocks:
        kind = block.get("type")
        if kind == "p":
            p = document.add_paragraph()
            add_inline_runs(p, block.get("text", ""))
        elif kind == "h3":
            p = document.add_paragraph(style="Heading 2")
            add_inline_runs(p, block.get("text", ""), base_size=12, base_color=TEAL, bold=True)
        elif kind in ("ul", "ol"):
            items = block.get("items", [])
            for index, item in enumerate(items, start=1):
                p = document.add_paragraph()
                p.paragraph_format.left_indent = Cm(0.55)
                p.paragraph_format.first_line_indent = Cm(-0.4)
                p.paragraph_format.space_after = Pt(3)
                p.paragraph_format.line_spacing = 1.1
                marker = "•" if kind == "ul" else f"{index}."
                marker_run = p.add_run(f"{marker}  ")
                marker_run.font.name = "Calibri"
                marker_run.font.size = Pt(10)
                marker_run.font.color.rgb = rgb(TEAL)
                marker_run.bold = True
                add_inline_runs(p, item, base_size=10.3)
        elif kind == "table":
            add_table(document, block)
        elif kind == "note":
            add_note(document, block)


def build_manual(manual: dict, output_path: str) -> None:
    document = Document()
    configure_document(document)
    document.core_properties.title = f"{manual.get('title', '')} — {manual.get('subtitle', '')}"
    document.core_properties.author = manual.get("brand", "")
    document.core_properties.subject = manual.get("tagline", "")
    document.core_properties.keywords = "GP5-STUDIO V1, Valeton GP-5, Web MIDI, manual"
    document.core_properties.comments = manual.get("copyright", "")
    section = document.sections[0]
    add_header_footer(section, manual)
    add_cover(document, manual)
    add_toc(document, manual)
    for section_data in manual.get("sections", []):
        heading = document.add_paragraph(style="Heading 1")
        add_inline_runs(heading, section_data.get("title", ""), base_size=18, base_color=TEAL, bold=True)
        add_blocks(document, section_data.get("blocks", []))
    document.save(output_path)


def main() -> int:
    if len(sys.argv) != 3:
        print("Uso: python build_manual_pdf.py <manual.json> <salida.docx>")
        return 2
    source, output = sys.argv[1], sys.argv[2]
    with open(source, "r", encoding="utf-8") as handle:
        manual = json.load(handle)
    os.makedirs(os.path.dirname(os.path.abspath(output)), exist_ok=True)
    build_manual(manual, output)
    print(f"DOCX generado: {output}")
    print(f"Secciones: {len(manual.get('sections', []))}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
