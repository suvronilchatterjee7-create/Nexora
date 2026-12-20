// Builds the day's report as a PDF: one summary, then an invoice for every deal.
import { dayOf, longDay, totals, signed } from '../src/BankPanel.tsx'

const INK = '#0B2F63', L = 18, R = 192
export async function buildReport(user, entries, day) {
  const list = entries.filter((e) => dayOf(e.at) === day)
  if (!list.length) return null
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }), t = totals(list)
  // The built-in PDF font only knows Latin letters, so any other script is drawn as a picture.
  const text = (s, x, y, size = 11, o = {}) => {
    s = String(s).replace(/[’‘]/g, "'").replace(/−/g, '-')
    doc.setFont('helvetica', o.bold ? 'bold' : 'normal').setFontSize(size).setTextColor(o.color || INK)
    if (!/[^\x20-\xFF]/.test(s)) return doc.text(s, x, y, { align: o.align || 'left' })
    const k = 4, c = document.createElement('canvas'), g = c.getContext('2d'), font = `${o.bold ? 700 : 400} ${size * k}px "Hanken Grotesk", "Nirmala UI", "Noto Sans", sans-serif`
    g.font = font; c.width = Math.ceil(g.measureText(s).width) + 8; c.height = Math.ceil(size * k * 1.6)
    g.font = font; g.fillStyle = o.color || INK; g.textBaseline = 'alphabetic'; g.fillText(s, 0, size * k * 1.15)
    const mm = 0.3528 / k, w = c.width * mm
    doc.addImage(c.toDataURL('image/png'), 'PNG', o.align === 'right' ? x - w : x, y - size * k * 1.15 * mm, w, c.height * mm)
  }
  const line = (y, c = '#A9C6E2') => doc.setDrawColor(c).setLineWidth(0.3).line(L, y, R, y)
  const band = (title) => { doc.setFillColor('#FFDB4D').rect(0, 0, 210, 26, 'F'); text('Nexora', L, 17, 20, { bold: true }); text(title, R, 16.5, 11, { align: 'right' }) }
  const number = (i) => `NX-${day.replaceAll('-', '')}-${String(i + 1).padStart(3, '0')}`
  const clock = (e) => new Date(e.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' ')

  band(longDay(day))
  text(`${user}'s market report`, L, 42, 20, { bold: true })
  text(t.net > 0 ? `Gained ${t.net} credits` : t.net < 0 ? `Lost ${-t.net} credits` : 'Broke even', L, 52, 14)
  let y = 64
  const facts = [['Money in', t.in], ['Money out', t.out], ['Saved by haggling', t.saved], ['Refunded by the vault', t.returned]]
  facts.forEach(([a, b], i) => { text(a, L + i * 44, y, 10); text(b, L + i * 44, y + 8, 16, { bold: true }) })
  y += 24
  const head = () => { [['Invoice', L], ['Time', 52], ['Deal', 74]].forEach(([a, x]) => text(a, x, y, 10, { bold: true })); text('Price', 160, y, 10, { bold: true, align: 'right' }); text('Gain or loss', R, y, 10, { bold: true, align: 'right' }); line(y + 2.5, INK); y += 9 }
  head()
  list.forEach((e, i) => {
    if (y > 272) { doc.addPage(); band(longDay(day)); y = 40; head() }
    text(number(i), L, y, 10); text(clock(e), 52, y, 10); text(e.result === 'Refunded' ? `Refund from ${e.other}, ${e.goods.toLowerCase()}` : `${e.role === 'buyer' ? 'Bought' : 'Sold'} ${e.goods.toLowerCase()} ${e.role === 'buyer' ? 'from' : 'to'} ${e.other}`, 74, y, 10)
    text(e.price, 160, y, 10, { align: 'right' }); text(signed(e.delta), R, y, 10, { align: 'right', bold: true }); line(y + 2.5); y += 8
  })

  list.forEach((e, i) => {
    if (i % 2 === 0) { doc.addPage(); band('Invoices') }
    const o = i % 2 ? 160 : 40, buyer = e.role === 'buyer', refunded = e.result === 'Refunded'
    text(`Invoice ${number(i)}`, L, o, 16, { bold: true }); text(`${longDay(day)}, ${clock(e)}`, R, o, 10, { align: 'right' })
    text('Sold by', L, o + 12, 10); text('Bought by', 108, o + 12, 10)
    const you = `${e.agent} (agent of ${user})`
    text(buyer ? e.other : you, L, o + 18, 12, { bold: true }); text(buyer ? you : e.other, 108, o + 18, 12, { bold: true })
    line(o + 25)
    const rows = [['Goods', `${e.goods}, ${e.rows} rows promised`], ['Inspection', `${e.unique} of ${e.rows} rows are unique`], ['Asking price', `${e.asked} credits`], ['Agreed price', `${e.price} credits`]]
    if (refunded) rows.push(['Refund from the vault', `-${e.price} credits`], ['Share of the cheat\'s deposit', `${e.bonus} credits`])
    if (e.proof) rows.push(['Network', `${e.proof.network}, paid in test ETH`])
    rows.forEach(([a, b], k) => { text(a, L, o + 34 + k * 8, 11); text(b, R, o + 34 + k * 8, 11, { align: 'right' }) })
    const end = o + 34 + rows.length * 8
    line(end - 3, INK); text(refunded ? `Returned to ${e.agent}` : buyer ? 'Total paid' : 'Total received', L, end + 5, 13, { bold: true }); text(`${refunded ? e.price + e.bonus : e.price} credits`, R, end + 5, 13, { bold: true, align: 'right' })
    if (e.proof) [['Payment', e.proof.lock], [refunded ? 'Refund' : 'Release', e.proof.settle], ['Contract', e.proof.contract]].forEach(([a, b], k) => { text(a, L, end + 12 + k * 5, 8); text(b, L + 18, end + 12 + k * 5, 8); if (e.proof.explorer) doc.link(L + 18, end + 9 + k * 5, 110, 4, { url: `${e.proof.explorer}/${k === 2 ? 'address' : 'tx'}/${b}` }) })
  })
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) { doc.setPage(p); text('Practice prototype. Credits are pretend, so this is not a tax invoice.', L, 288, 9); text(`Page ${p} of ${pages}`, R, 288, 9, { align: 'right' }) }
  return { doc, count: list.length, file: `nexora-report-${day}.pdf` }
}

export async function exportReport(user, entries, day) {
  try {
    const r = await buildReport(user, entries, day)
    if (!r) return `There are no finished deals ${day === dayOf() ? 'today' : 'on that day'}, so there is nothing to export yet.`
    r.doc.save(r.file)
    return `Saved ${r.file} with ${r.count} ${r.count === 1 ? 'invoice' : 'invoices'}. Look in your Downloads folder.`
  } catch (e) { console.error(e); return 'The report could not be made. Please try again.' }
}
