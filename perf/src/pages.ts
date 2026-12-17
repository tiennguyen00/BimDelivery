/** The live site: the report is about what visitors get, not a local build. */
export const SITE = 'https://bimdelivery.vn';

/**
 * One page of each kind (spec 0027). Pages of a kind share a layout, so one
 * stands for the rest. The list is fixed so that two reports compare the same
 * pages: if an editor renames or deletes the project or the post below, the
 * report says that page could not be measured, and its path is changed here.
 */
export const PAGES = [
  { name: 'Home', path: '/' },
  { name: 'About us', path: '/about-us' },
  { name: 'Service', path: '/architectural-bim' },
  { name: 'Project list', path: '/project' },
  { name: 'Project details', path: '/project/coastal-hotel' },
  { name: 'Blog list', path: '/blog' },
  { name: 'Blog post', path: '/blog/lod-in-bim-explained' },
  { name: 'FAQ', path: '/faq' },
  { name: 'Contact us', path: '/contact-us' },
] as const;
