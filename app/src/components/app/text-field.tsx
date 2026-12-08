import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

/** Field shadcn standar: label + input + deskripsi + error. */
export function TextField({
  name,
  label,
  description,
  error,
  ...props
}: React.ComponentProps<typeof Input> & {
  name: string;
  label: React.ReactNode;
  description?: React.ReactNode;
  error?: string;
}) {
  return (
    <Field data-invalid={Boolean(error) || undefined}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Input id={name} name={name} aria-invalid={Boolean(error) || undefined} {...props} />
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldError>{error}</FieldError>
    </Field>
  );
}
