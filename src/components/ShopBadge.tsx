/**
 * Shop name chip. Shows plain text by default.
 * Once you have official logo files (see INTEGRATION.md), register them here:
 *   takealot: "/shops/takealot.svg"
 */
const SHOP_LOGOS: Record<string, string> = {};

export function ShopBadge({ slug, name }: { slug: string; name: string }) {
  const logo = SHOP_LOGOS[slug];
  return (
    <span className="pf-shop">
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt={name} width={64} height={16} />
      ) : (
        <>
          <span className="pf-shop-dot" aria-hidden="true" />
          {name}
        </>
      )}
    </span>
  );
}
