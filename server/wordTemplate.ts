import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  HeadingLevel,
  AlignmentType,
} from "docx";

export async function generateWordQuestionTemplateBuffer(): Promise<Buffer> {
  const borderStyle = {
    style: BorderStyle.SINGLE,
    size: 6,
    color: "94A3B8",
  };
  const cellBorders = {
    top: borderStyle,
    bottom: borderStyle,
    left: borderStyle,
    right: borderStyle,
  };

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [
              new TextRun({
                text: "TEMPLATE NASKAH SOAL UJIAN (EXAMGUARD ID)",
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 160 },
            children: [
              new TextRun({
                text: "Petunjuk Format: (1) Awali setiap soal dengan nomor urut seperti 1., 2., dst. (2) Pilihan ganda menggunakan huruf A., B., C., D., E. (boleh menyertakan gambar, tabel, maupun Equation Word). (3) Tulis Kunci: ... (kosongkan jika akan diisi manual saat pratinjau). (4) Tulis Bobot: ... sehingga total seluruh soal tepat 100.",
                italics: true,
                size: 20,
              }),
            ],
          }),

          // Soal 1: Pilihan Ganda dengan Rumus Matematika & A-E
          new Paragraph({
            spacing: { before: 120, after: 60 },
            children: [
              new TextRun({
                text: "1. Tentukan turunan pertama dari fungsi $f(x) = 3x^4 - 2x^2 + \\frac{1}{2}x - 7$ adalah ...",
                bold: false,
              }),
            ],
          }),
          new Paragraph({ children: [new TextRun("A. $f'(x) = 12x^3 - 4x + \\frac{1}{2}$")] }),
          new Paragraph({ children: [new TextRun("B. $f'(x) = 12x^3 - 2x + \\frac{1}{2}$")] }),
          new Paragraph({ children: [new TextRun("C. $f'(x) = 6x^3 - 4x + 1$")] }),
          new Paragraph({ children: [new TextRun("D. $f'(x) = 12x^2 - 4x + \\frac{1}{2}$")] }),
          new Paragraph({ children: [new TextRun("E. $f'(x) = 12x^3 - 4x - 7$")] }),
          new Paragraph({
            spacing: { after: 160 },
            children: [
              new TextRun({ text: "Kunci: A", bold: true }),
              new TextRun(" | "),
              new TextRun({ text: "Bobot: 25", bold: true }),
            ],
          }),

          // Soal 2: Pilihan Ganda Kimia + Tabel Data
          new Paragraph({
            spacing: { before: 120, after: 60 },
            children: [
              new TextRun(
                "2. Perhatikan tabel data hasil titrasi larutan asam kuat $\\ce{H2SO4}$ $0{,}1\\text{ M}$ menggunakan $\\ce{NaOH}$ $0{,}1\\text{ M}$ berikut:"
              ),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    borders: cellBorders,
                    columnSpan: 2,
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: [new TextRun({ text: "Data Percobaan Titrasi Asam-Basa", bold: true })],
                      }),
                    ],
                  }),
                  new TableCell({
                    borders: cellBorders,
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: [new TextRun({ text: "Volume Titran", bold: true })],
                      }),
                    ],
                  }),
                ],
              }),
              new TableRow({
                children: [
                  new TableCell({ borders: cellBorders, children: [new Paragraph("Percobaan")] }),
                  new TableCell({ borders: cellBorders, children: [new Paragraph("Volume $\\ce{H2SO4}$ (mL)")] }),
                  new TableCell({ borders: cellBorders, children: [new Paragraph("Volume $\\ce{NaOH}$ (mL)")] }),
                ],
              }),
              new TableRow({
                children: [
                  new TableCell({ borders: cellBorders, children: [new Paragraph("1")] }),
                  new TableCell({ borders: cellBorders, children: [new Paragraph("25")] }),
                  new TableCell({ borders: cellBorders, children: [new Paragraph("50")] }),
                ],
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 80 },
            children: [
              new TextRun("Reaksi setara netralisasi yang terjadi antara $\\ce{H2SO4}$ dan $\\ce{NaOH}$ adalah ..."),
            ],
          }),
          new Paragraph({ children: [new TextRun("A. $\\ce{H2SO4 + NaOH -> NaHSO4 + H2O}$")] }),
          new Paragraph({ children: [new TextRun("B. $\\ce{H2SO4 + 2NaOH -> Na2SO4 + 2H2O}$")] }),
          new Paragraph({ children: [new TextRun("C. $\\ce{2H2SO4 + NaOH -> Na2SO4 + H2O}$")] }),
          new Paragraph({ children: [new TextRun("D. $\\ce{H2SO4 + 2NaOH -> Na2S + 2H2O}$")] }),
          new Paragraph({ children: [new TextRun("E. $\\ce{H2SO4 + NaOH -> Na2SO4 + H2}$")] }),
          new Paragraph({
            spacing: { after: 160 },
            children: [
              new TextRun({ text: "Kunci: B", bold: true }),
              new TextRun(" | "),
              new TextRun({ text: "Bobot: 25", bold: true }),
            ],
          }),

          // Soal 3: Isian Singkat / Bahasa Arab RTL
          new Paragraph({
            spacing: { before: 120, after: 60 },
            children: [
              new TextRun("3. [Isian Singkat] Tuliskan arti kalimat bahasa Arab berikut ke dalam Bahasa Indonesia: السَّلَامُ عَلَيْكُمْ"),
            ],
          }),
          new Paragraph({
            spacing: { after: 160 },
            children: [
              new TextRun({ text: "Kunci: Semoga keselamatan tercurah atas kalian", bold: true }),
              new TextRun(" | "),
              new TextRun({ text: "Bobot: 25", bold: true }),
            ],
          }),

          // Soal 4: Uraian / Esai
          new Paragraph({
            spacing: { before: 120, after: 60 },
            children: [
              new TextRun(
                "4. [Uraian] Hitung nilai integral tentu $\\int_{0}^{2} (3x^2 + 2x)\\,dx$ lengkap beserta langkah penyelesaiannya."
              ),
            ],
          }),
          new Paragraph({
            spacing: { after: 160 },
            children: [
              new TextRun({ text: "Kunci: 12", bold: true }),
              new TextRun(" | "),
              new TextRun({ text: "Bobot: 25", bold: true }),
            ],
          }),
        ],
      },
    ],
  });

  return await Packer.toBuffer(doc);
}
