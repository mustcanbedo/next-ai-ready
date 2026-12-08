export default function AgentLink({ href, className = "text-link", children }) {
  return <a className={className} href={href}>{children}</a>;
}
