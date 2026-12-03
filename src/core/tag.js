// A single timer's optional tag: a picture id and maybe a typed name,
// { pic: 'park' } or { pic: 'star', label: 'Piano' }. Pure; the pictures
// themselves live in ui/pictures.js (an unknown id draws as a star).

export const MAX_TAG_LABEL = 24;

/** A tag cleaned for saving or showing, or null when it isn't one. */
export function cleanTag(tag) {
  if (!tag || typeof tag !== 'object' || typeof tag.pic !== 'string' || !/^[a-z]{1,16}$/.test(tag.pic)) return null;
  const label = typeof tag.label === 'string' ? tag.label.trim().slice(0, MAX_TAG_LABEL) : '';
  return label ? { pic: tag.pic, label } : { pic: tag.pic };
}
