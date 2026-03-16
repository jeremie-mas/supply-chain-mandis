import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const formatCFA = (amount: number) => `${amount.toLocaleString()} F CFA`;

interface ExportColumn {
  header: string;
  key: string;
}

// CSV Export
export function exportCSV(data: Record<string, any>[], columns: ExportColumn[], filename: string) {
  const header = columns.map(c => c.header).join(';');
  const rows = data.map(row => columns.map(c => `"${String(row[c.key] ?? '').replace(/"/g, '""')}"`).join(';'));
  const csv = '\uFEFF' + [header, ...rows].join('\n'); // BOM for Excel
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, `${filename}.csv`);
}

// PDF Export
export function exportPDF(
  title: string,
  subtitle: string,
  data: Record<string, any>[],
  columns: ExportColumn[],
  filename: string,
  options?: { totals?: Record<string, string> }
) {
  const doc = new jsPDF('landscape', 'mm', 'a4');

  // Header
  doc.setFontSize(18);
  doc.setTextColor(30, 58, 138);
  doc.text('MANDIS_SCM', 14, 18);
  doc.setFontSize(14);
  doc.setTextColor(0, 0, 0);
  doc.text(title, 14, 28);
  doc.setFontSize(10);
  doc.setTextColor(100, 100, 100);
  doc.text(subtitle, 14, 35);
  doc.text(`Généré le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}`, 14, 41);

  // Table
  autoTable(doc, {
    startY: 48,
    head: [columns.map(c => c.header)],
    body: data.map(row => columns.map(c => String(row[c.key] ?? ''))),
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [245, 247, 250] },
    margin: { left: 14, right: 14 },
  });

  // Totals
  if (options?.totals) {
    const finalY = (doc as any).lastAutoTable?.finalY || 100;
    let y = finalY + 10;
    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    Object.entries(options.totals).forEach(([label, value]) => {
      doc.setFont('helvetica', 'bold');
      doc.text(`${label}: `, 14, y);
      doc.setFont('helvetica', 'normal');
      doc.text(value, 60, y);
      y += 7;
    });
  }

  doc.save(`${filename}.pdf`);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export { formatCFA };
