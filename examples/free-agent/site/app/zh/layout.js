import SiteLayout, { siteMetadata } from "../site-layout.js";

export const metadata = siteMetadata("zh");

export default function Layout({ children }) {
  return <SiteLayout locale="zh">{children}</SiteLayout>;
}
