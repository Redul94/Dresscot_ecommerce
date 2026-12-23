import { notFound } from "next/navigation";
import { parseProductId } from "../../catalog";
import ProductScreen from "../../product-screen";

export default async function EditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { id } = await params;
  const productId = parseProductId(id);

  if (productId === null) notFound();

  const { saved } = await searchParams;
  return <ProductScreen id={productId} saved={saved} />;
}