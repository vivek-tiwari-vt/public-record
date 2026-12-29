// Draws counts per year as columns. A column is a button: pressing it reads that year's records.
// Both sites use this file and year-chart.css. A test keeps the two copies the same.
const MAX_COLUMNS = 25;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.flat().filter(child => child !== null && child !== undefined));
  return node;
}
const number = value => Number(value).toLocaleString("en-US");

/** Whole-number axis steps, at most four of them. */
export function axisSteps(highest) {
  const power = 10 ** Math.floor(Math.log10(Math.max(1, highest / 4)));
  const step = Math.max(1, [1, 2, 5, 10].map(factor => factor * power).find(size => size * 4 >= highest));
  return Array.from({ length: Math.ceil(highest / step) + 1 }, (_, index) => index * step);
}

/** One entry for each year up to now, so a year without records shows as a gap and not as nothing. */
export function everyYear(years, thisYear, first = Math.min(...years.map(({ year }) => year))) {
  const known = new Map(years.map(item => [item.year, item]));
  const from = Math.max(first, thisYear - MAX_COLUMNS + 1);
  return {
    columns: Array.from({ length: thisYear - from + 1 }, (_, index) => known.get(from + index) ?? { year: from + index, total: 0 }),
    earlier: years.filter(({ year }) => year < from).reduce((sum, { total }) => sum + total, 0),
  };
}

/**
 * Build the chart.
 *
 * :param title: What is counted, such as "Violations recorded per year".
 * :param years: [{year, total, open}], as lookup_address returns them. Without open there is one color.
 * :param undated: How many records have no usable date.
 * :param open: What the open part means, such as "Still open".
 * :param rest: What the other part means, such as "Not marked open".
 * :param first: The first year to draw, so that several charts line up.
 * :param onPick: Called with a year, or null when the visitor lets go of it.
 */
export function yearChart({ title, years, undated = 0, open = "Still open", rest = "Not marked open", first, onPick }) {
  const thisYear = Math.max(new Date().getFullYear(), ...years.map(({ year }) => year));
  const { columns, earlier } = everyYear(years, thisYear, first);
  const steps = axisSteps(Math.max(1, ...columns.map(({ total }) => total)));
  const top = steps.at(-1);
  const split = years.some(item => item.open !== undefined);
  const highest = columns.reduce((best, item) => (item.total >= best.total ? item : best), columns[0]);
  const every = columns.length > 14 ? 5 : columns.length > 8 ? 2 : 1;
  const say = ({ year, total, open: still }) => [`${year}${year === thisYear ? " so far" : ""}`, `${number(total)} ${total === 1 ? "record" : "records"}`, ...(split && total ? [`${number(still)} ${open.toLowerCase()}`] : [])];

  const tip = el("div", { className: "yc-tip", hidden: true });
  const plot = el("div", { className: "yc-plot" });
  const buttons = columns.map((item, index) => {
    const part = (kind, value) => {
      if (!value) return null;
      const node = el("span", { className: `yc-part ${kind}` });
      node.style.height = `${(value / top) * 100}%`;
      return node;
    };
    const still = item.open ?? 0;
    const button = el("button", { type: "button", className: "yc-year", disabled: !item.total || !onPick },
      el("span", { className: "yc-stack" },
        item === highest && item.total ? el("b", { className: "yc-value" }, number(item.total)) : null,
        part("rest", split ? item.total - still : 0),
        part("open", split ? still : item.total)),
      el("span", { className: "yc-tick" }, item.year % every === 0 || columns.length <= 8 ? String(item.year) : ""));
    button.classList.toggle("one", !split);
    button.ariaLabel = `${say(item).join(", ")}${item.total && onPick ? ". Show these records" : ""}`;
    button.ariaPressed = "false";
    const show = () => {
      const [year, total, ...more] = say(item);
      tip.replaceChildren(el("b", {}, total), el("span", {}, year), ...more.map(text => el("span", {}, text)));
      tip.hidden = false;
      tip.style.left = `${((index + 0.5) / columns.length) * 100}%`;
      tip.dataset.side = index < columns.length / 3 ? "right" : index > (columns.length * 2) / 3 ? "left" : "middle";
    };
    const slot = el("div", { className: "yc-slot" }, button);
    slot.onpointerenter = show;
    slot.onpointerleave = () => { tip.hidden = true; };
    button.onfocus = show;
    button.onblur = () => { tip.hidden = true; };
    button.onclick = () => {
      const picked = button.ariaPressed !== "true";
      buttons.forEach(slotted => { slotted.firstChild.ariaPressed = String(picked && slotted.firstChild === button); });
      plot.classList.toggle("picked", picked);
      onPick(picked ? item.year : null);
    };
    return slot;
  });
  plot.append(
    ...steps.map(step => {
      const line = el("div", { className: "yc-line" }, el("span", {}, number(step)));
      line.style.bottom = `${(step / top) * 100}%`;
      line.ariaHidden = "true";
      return line;
    }),
    el("div", { className: "yc-years" }, buttons), tip);

  const left = [earlier ? `${number(earlier)} older` : "", undated ? `${number(undated)} with no usable date` : ""].filter(Boolean).join(" and ");
  const rows = [...years].reverse();
  return el("figure", { className: "yc" },
    el("figcaption", {}, el("b", {}, title), onPick ? " Press a year to read its records." : ""),
    split ? el("ul", { className: "yc-key" }, el("li", { className: "open" }, open), el("li", { className: "rest" }, rest)) : null,
    plot,
    left ? el("p", { className: "yc-left" }, `Not drawn: ${left}.`) : null,
    el("details", {}, el("summary", {}, "The same numbers as a table"),
      el("table", {},
        el("thead", {}, el("tr", {}, ["Year", "Records", ...(split ? [open] : [])].map(text => el("th", { scope: "col" }, text)))),
        el("tbody", {}, rows.map(item => el("tr", {}, [item.year, number(item.total), ...(split ? [number(item.open)] : [])].map(value => el("td", {}, String(value)))))))));
}
