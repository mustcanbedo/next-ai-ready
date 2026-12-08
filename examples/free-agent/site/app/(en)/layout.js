import SiteLayout, { siteMetadata } from "../site-layout.js";

export const metadata = siteMetadata("en");

export default function Layout({ children }) {
  return <SiteLayout locale="en">{children}</SiteLayout>;
}
