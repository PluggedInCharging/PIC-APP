import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

async function loadLogo() {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}pwa-192x192.png`);
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

// Branded PDF of the selected station requests — a leave-behind for venue owners.
export async function exportRequestsPdf(requests) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 40;

  const logo = await loadLogo();
  if (logo) doc.addImage(logo, "PNG", margin, 32, 40, 40);

  const textX = logo ? margin + 52 : margin;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(19, 41, 75);
  doc.text("Plugged In Charging", textX, 52);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(43, 165, 36);
  doc.text("Station Requests", textX, 68);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${requests.length} request${requests.length === 1 ? "" : "s"} · exported ${new Date().toLocaleString()}`,
    margin,
    92,
  );

  autoTable(doc, {
    startY: 104,
    margin: { left: margin, right: margin },
    head: [["Date & Time", "Requester", "Contact", "Location", "Details"]],
    body: requests.map((r) => [
      r.createdAt ? new Date(r.createdAt).toLocaleString() : "",
      r.name || "",
      [r.phone, r.email].filter(Boolean).join("\n"),
      r.coordinates
        ? `${r.coordinates.latitude.toFixed(5)}, ${r.coordinates.longitude.toFixed(5)}`
        : "—",
      r.description || "",
    ]),
    styles: {
      fontSize: 9,
      cellPadding: 5,
      valign: "top",
      overflow: "linebreak",
      textColor: [30, 41, 59],
    },
    headStyles: { fillColor: [19, 41, 75], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [244, 246, 251] },
    columnStyles: {
      0: { cellWidth: 92 },
      1: { cellWidth: 78 },
      2: { cellWidth: 108 },
      3: { cellWidth: 78 },
      4: { cellWidth: "auto" },
    },
  });

  doc.save(`pic-requests-${new Date().toISOString().slice(0, 10)}.pdf`);
}
