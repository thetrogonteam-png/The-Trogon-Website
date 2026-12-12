/** The Trogon bird-and-T mark, with the white-T version in dark mode. */
export function Mark({ style, className = '' }: { style?: React.CSSProperties; className?: string }) {
  return (<>
    <img src="/brand/mark.png" alt="" className={`mark-img mark-light ${className}`} style={style} />
    <img src="/brand/mark-dark.png" alt="" className={`mark-img mark-dark ${className}`} style={style} />
  </>);
}
