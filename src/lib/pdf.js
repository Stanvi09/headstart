import { jsPDF } from 'jspdf'
import { autoTable } from 'jspdf-autotable'
import { summarize, overuseLevel } from './clinical'
import { heuristicTriggerWeights } from './insights'
import { effectiveScreenHours } from './risk'
import { SYMPTOMS } from './alerts'

/** 1-click 14-day clinical report. */
export function exportClinicalPdf({ patient, logs, doctorName }) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const L = logs.filter((l) => l.sleep_hours != null)
  const s = summarize(L)
  const mo = overuseLevel(s)
  const brand = [47, 111, 98]

  doc.setFillColor(...brand); doc.rect(0, 0, W, 70, 'F')
  doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(18)
  doc.text('HeadStart · 14-Day Headache & Trigger Report', 40, 32)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10)
  doc.text(`Generated ${new Date().toLocaleString()}  ·  Prepared for ${doctorName}`, 40, 52)

  doc.setTextColor(30); doc.setFontSize(12); doc.setFont('helvetica', 'bold')
  doc.text(`Patient: ${patient.full_name}`, 40, 98)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10)
  doc.text(`${patient.department_or_hostel || ''}   ·   Period: ${L[0]?.log_date || '-'} to ${L[L.length - 1]?.log_date || '-'} (${s.days} logged days)`, 40, 114)

  autoTable(doc, {
    startY: 130, theme: 'grid', headStyles: { fillColor: brand }, styles: { fontSize: 9.5 },
    head: [['Headache days (pain >= 4)', 'Severe days (>= 7)', 'Avg pain', 'Avg sleep', 'Days < 5h sleep', 'Skipped-meal days', 'Avg water']],
    body: [[s.headacheDays, s.severeDays, s.avgPain.toFixed(1), `${s.avgSleep.toFixed(1)} h`, s.shortSleepDays, s.skippedDays, `${s.avgWater.toFixed(1)} L`]],
  })

  let y = doc.lastAutoTable.finalY + 18
  const col = { danger: [180, 50, 42], warn: [163, 91, 0], ok: [47, 125, 85] }[mo.tone]
  doc.setDrawColor(...col); doc.setLineWidth(1.2); doc.roundedRect(40, y, W - 80, 44, 4, 4)
  doc.setTextColor(...col); doc.setFont('helvetica', 'bold'); doc.text(`Medication: ${mo.label}`, 52, y + 18)
  doc.setTextColor(60); doc.setFont('helvetica', 'normal'); doc.text(`${mo.text} Total doses: ${s.totalDoses}.`, 52, y + 33, { maxWidth: W - 104 })
  y += 64

  // daily pain bar strip
  doc.setTextColor(30); doc.setFont('helvetica', 'bold'); doc.text('Daily pain (0–10)', 40, y); y += 8
  const bw = (W - 80) / Math.max(L.length, 1)
  L.forEach((l, i) => {
    const h = (l.pain_level / 10) * 60
    doc.setFillColor(...(l.pain_level >= 6 ? [194, 65, 12] : [232, 170, 140]))
    doc.rect(40 + i * bw + 2, y + 60 - h, bw - 4, h, 'F')
    doc.setFontSize(7); doc.setTextColor(110); doc.text(l.log_date.slice(5), 40 + i * bw + bw / 2, y + 72, { align: 'center' })
  })
  doc.setFontSize(10); y += 88

  const w = heuristicTriggerWeights(L)
  autoTable(doc, {
    startY: y, theme: 'striped', headStyles: { fillColor: brand }, styles: { fontSize: 9.5 },
    head: [['Trigger', 'Days present', 'Avg pain with', 'Avg pain without', 'Pain lift']],
    body: w.map((r) => [r.label, r.daysWith, r.avgPainWith?.toFixed(1) ?? '-', r.avgPainWithout?.toFixed(1) ?? '-', `${r.lift > 0 ? '+' : ''}${r.lift.toFixed(1)}`]),
  })

  const sym = Object.entries(s.symptomCounts).map(([k, v]) => `${SYMPTOMS.find((x) => x.key === k)?.label || k}: ${v}d`).join('   ·   ')
  y = doc.lastAutoTable.finalY + 16
  doc.setTextColor(60); doc.text(`Reported symptoms: ${sym || 'none'}. Aura reported on ${s.auraDays} of ${s.headacheDays} headache days.`, 40, y, { maxWidth: W - 80 })

  autoTable(doc, {
    startY: y + 18, theme: 'grid', headStyles: { fillColor: brand }, styles: { fontSize: 8.5 },
    head: [['Date', 'Sleep h', 'Screen h', 'Verified screen', 'Water L', 'Meals', 'Caffeine', 'Pain', 'Meds', 'Risk %']],
    body: L.map((l) => [l.log_date, l.sleep_hours, effectiveScreenHours(l).toFixed(1), `${l.auto_tracked_screen_mins} min`, l.hydration_liters ?? '-', l.skipped_meals ? 'Skipped' : 'OK', l.caffeine_cups, l.pain_level, l.painkiller_count, l.risk_score]),
  })

  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(130)
    doc.text('Self-reported data with auto-tracked screen minutes. Supports clinical judgement; not a diagnosis. Confidential.', 40, doc.internal.pageSize.getHeight() - 20)
    doc.text(`${i}/${pages}`, W - 40, doc.internal.pageSize.getHeight() - 20, { align: 'right' })
  }
  doc.save(`HeadStart_${patient.full_name.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`)
}

/** Medical certificate issued by the doctor; shareable with professors (no symptoms or health logs). */
export function exportCertificatePdf(cert) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const brand = [79, 70, 229]
  const fmt = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
  const sev = { mild: 'Mild', moderate: 'Moderate', severe: 'Severe' }[cert.severity] || cert.severity

  doc.setFillColor(...brand); doc.rect(0, 0, W, 80, 'F')
  doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(22)
  doc.text('Medical Certificate', 40, 44)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10)
  doc.text(`HeadStart · Certificate code ${cert.code}`, 40, 64)

  doc.setTextColor(30); doc.setFontSize(12)
  let y = 120
  const para = (t) => { const lines = doc.splitTextToSize(t, W - 80); doc.text(lines, 40, y); y += lines.length * 16 + 10 }
  para(`This is to certify that ${cert.student_name}${cert.student_dept ? ` (${cert.student_dept})` : ''} was reviewed by ${cert.doctor_name} for a migraine episode assessed as ${sev.toLowerCase()} in severity.`)
  para(cert.rest_days > 0
    ? `They are medically advised to rest from academic work for ${cert.rest_days} day${cert.rest_days > 1 ? 's' : ''}, from ${fmt(cert.valid_from)} to ${fmt(cert.valid_until)}, and are recommended for a deadline extension or retest for work falling in this period.`
    : `No full rest days were advised, but the episode on ${fmt(cert.valid_from)} is medically confirmed and may justify a deadline extension or retest.`)
  if (cert.remark) para(`Doctor's remark: ${cert.remark}`)

  autoTable(doc, {
    startY: y, theme: 'grid', headStyles: { fillColor: brand }, styles: { fontSize: 10 },
    head: [['Severity', 'Rest days', 'Valid from', 'Valid until', 'Issued']],
    body: [[sev, cert.rest_days, fmt(cert.valid_from), fmt(cert.valid_until), cert.issued_at ? new Date(cert.issued_at).toLocaleString() : '-']],
  })
  if (cert.items?.length) {
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 18, theme: 'striped', headStyles: { fillColor: brand }, styles: { fontSize: 10 },
      head: [['Course', 'Item', 'Due', 'Professor']],
      body: cert.items.map((i) => [i.course, `${i.title} (${i.type})`, i.due, i.professor_name || '-']),
    })
  }
  y = (doc.lastAutoTable?.finalY || y) + 50
  doc.setDrawColor(160); doc.line(40, y, 240, y)
  doc.setFontSize(10); doc.setTextColor(60)
  doc.text(`${cert.doctor_name}`, 40, y + 14)
  doc.text('Reviewing doctor (digitally issued in HeadStart)', 40, y + 28)

  doc.setFontSize(8.5); doc.setTextColor(120)
  doc.text(`Verify: sign in to HeadStart as faculty and enter code ${cert.code}. This certificate contains no diagnosis or symptom details.`, 40, H - 24, { maxWidth: W - 80 })
  doc.save(`HeadStart_Certificate_${cert.student_name.replace(/\s+/g, '_')}_${cert.valid_from}.pdf`)
}
