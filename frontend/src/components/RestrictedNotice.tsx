export function RestrictedNotice({
  show,
  text = "Consulta habilitada; edicion restringida por rol."
}: {
  show: boolean;
  text?: string;
}) {
  if (!show) {
    return null;
  }
  return <div className="restricted-notice">{text}</div>;
}
