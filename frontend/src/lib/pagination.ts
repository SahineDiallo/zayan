// Ellipsis-windowed page numbering: shows page 1 and the last page, plus a
// ±1-page window around the current page, with 'ellipsis' sentinels for gaps.
// Shows every page when there are 7 or fewer. Shared by any UI that paginates
// a list this way (product grid, vendor product table, ...).
export function getPageNumbers(currentPage: number, totalPages: number): (number | 'ellipsis')[] {
  const pages: (number | 'ellipsis')[] = [];

  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  pages.push(1);

  if (currentPage > 3) {
    pages.push('ellipsis');
  }

  for (let i = Math.max(2, currentPage - 1); i <= Math.min(totalPages - 1, currentPage + 1); i++) {
    pages.push(i);
  }

  if (currentPage < totalPages - 2) {
    pages.push('ellipsis');
  }

  if (totalPages > 1) {
    pages.push(totalPages);
  }

  return pages;
}
