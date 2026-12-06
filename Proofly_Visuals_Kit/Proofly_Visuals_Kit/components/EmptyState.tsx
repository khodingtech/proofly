type Props = {
  kind: "reviews" | "codes" | "search";
  title: string;
  body?: string;
  action?: React.ReactNode;
};

export function EmptyState({ kind, title, body, action }: Props) {
  return (
    <div className="pf-empty">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/visuals/empty-${kind}.svg`} width={240} height={173} alt="" />
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {action}
    </div>
  );
}
