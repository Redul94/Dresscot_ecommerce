import ProductScreen from "../product-screen";

export default async function NewProductPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const { saved } = await searchParams;
  return <ProductScreen id={null} saved={saved} />;
}