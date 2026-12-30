import { select } from 'd3';

const GAP = 6; // px kept clear between neighbouring axis labels

const overlaps = (a: DOMRect, b: DOMRect) =>
  a.left < b.right + GAP &&
  b.left < a.right + GAP &&
  a.top < b.bottom &&
  b.top < a.bottom;

// Hide axis labels that would run into each other: keep every label, or every
// 2nd, 3rd, ... until the ones left are clear. `isMinor` marks labels that only
// show where the others leave room. The tick lines all stay.
export function thinLabels(axisg, isMinor: (i: number) => boolean = () => false) {
  const labels: SVGTextElement[] = axisg.selectAll('.tick text').nodes();
  labels.forEach(l => select(l).style('display', null));
  const boxes = labels.map(l => l.getBoundingClientRect());
  const major = labels.map((_, i) => i).filter(i => !isMinor(i));

  let step = 1;
  const clear = (shown: number[]) =>
    shown.every((i, n) => n === 0 || !overlaps(boxes[shown[n - 1]], boxes[i]));
  const every = () => major.filter((_, n) => n % step === 0);
  while (step < major.length && !clear(every())) step++;

  const shown = every();
  labels.forEach((_, i) => {
    if (isMinor(i) && !shown.some(s => overlaps(boxes[s], boxes[i]))) {
      shown.push(i);
    }
  });
  labels.forEach((l, i) => {
    if (!shown.includes(i)) select(l).style('display', 'none');
  });
}

// Shorten a chart title or axis name to the room it has. The full text stays
// available on hover.
export function fitText(texts, maxWidth: number) {
  texts.each(function fit(this: SVGTextElement) {
    const full = this.textContent || '';
    if (this.getComputedTextLength() <= maxWidth) return;
    let end = full.length;
    while (end > 1 && this.getComputedTextLength() > maxWidth) {
      end -= 1;
      this.textContent = `${full.slice(0, end).trimEnd()}…`;
    }
    select(this)
      .append('title')
      .text(full);
  });
}
