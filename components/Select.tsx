export default function Select({
  name,
  options,
  defaultValue,
  placeholder = "-",
  required = false,
}: {
  name: string;
  options: readonly string[] | { value: string; label: string }[];
  defaultValue?: string | number | null;
  placeholder?: string | null;
  required?: boolean;
}) {
  const opts = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  return (
    <select name={name} defaultValue={defaultValue == null ? "" : String(defaultValue)} required={required}>
      {placeholder !== null && <option value="">{placeholder}</option>}
      {opts.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
