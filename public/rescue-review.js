// Reuse the server's order. A map distance is context, never evidence of access.
export function breakdown(item) {
  const s = item.score;
  return "Danger " + s.danger + "/3 · People " + (item.people ?? "unknown") +
    " · Mobility " + s.mobility + " · Worsening " + s.rising + " · Wait " + s.waiting + " min";
}

export function explanation(item) {
  const first = item.choices[0];
  return first ? "Suggested " + first.name + " · " + item.suggestion.reason + " · " + first.capacity + " places"
    : item.reason;
}

export function reviewLines(item) {
  if (!item) return [];
  const alternatives=item.choices.slice(1).map(u=>u.name+" ("+u.capacity+")");
  return [breakdown(item),explanation(item),...(alternatives.length?["Alternatives · "+alternatives.join(", ")]:[])];
}

export function reviewFields(item) {
  return { revision:item.revision, reviewId:item.reviewId };
}

export function dispatch(unitId, verifiedPoint, item) {
  return {action:"dispatch", unitId, verifiedPoint,
    ...(item ? { review:{id:item.reviewId,accessConfirmed:true} } : {}) };
}

// Keep a draft across polling and clock updates, but do not carry the officer's
// confirmation to another unit, assessment, report revision or resident pin.
export function reconcile(draft, item, point) {
  if (draft.reviewId === item.reviewId) return draft;
  const initial = draft.reviewId == null;
  return { ...draft, point, reviewId:item.reviewId, sure:false, picking:false,
    unit:initial ? item.choices[0]?.id ?? "" : "", changed:!initial };
}
