/**
 * Brand wordmark rendered in Montserrat SemiBold (600) with SchoolChakra
 * design-token brand colors on light or dark hero surfaces.
 * Size inherits from parent or can be customized via `className` / `style`.
 */
export function Wordmark({ variant = 'light', className = '', style }) {
  const isDark = variant === 'dark';

  return (
    <span
      className={`inline-block whitespace-nowrap select-none font-display font-semibold tracking-brand ${className}`}
      style={style}
    >
      <span className={isDark ? 'text-brand-wordmark-dark-left' : 'text-brand-school-navy'}>SCHOOL</span>
      <span className={isDark ? 'text-brand-wordmark-dark-right' : 'text-brand-chakra-blue'}>CHAKRA</span>
    </span>
  );
}

export default Wordmark;
