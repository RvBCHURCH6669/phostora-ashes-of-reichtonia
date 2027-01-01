/** The page was opened with `?debug`: a hidden fast-forward for testing. Players never see it. */
export const DEV = typeof location !== 'undefined' && /[?&]debug\b/.test(location.search);
