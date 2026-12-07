import "./style.css";

export const metadata = {
  title: "Demo Shop Catalog",
  description: "Search the public product catalog by product name or tag.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
