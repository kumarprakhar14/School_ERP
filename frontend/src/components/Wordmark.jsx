/**
 * Brand wordmark rendered in Montserrat SemiBold (600) with the exact
 * SchoolChakra brand colors (#001A65 and #0066D6) on light surfaces, or
 * higher-contrast blue tones when `variant="dark"` is used on dark hero backgrounds.
 * Size inherits from parent or can be customized per usage via `className` / `style`.
 */
export function Wordmark({ variant = 'light', className = '', style = {} }) {
  const isDark = variant === 'dark';

  return (
    <span
      className={`inline-block whitespace-nowrap select-none ${className}`}
      style={{
        fontFamily: "'Montserrat', sans-serif",
        fontWeight: 600,
        letterSpacing: '0.12em',
        ...style,
      }}
    >
      <span style={{ color: isDark ? '#3B82F6' : '#001A65' }}>SCHOOL</span>
      {/* {' '} */}
      <span style={{ color: isDark ? '#1EA7FD' : '#0066D6' }}>CHAKRA</span>
    </span>
  );
}

export default Wordmark;
