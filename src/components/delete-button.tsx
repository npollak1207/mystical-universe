"use client";

/** A delete <form> that asks for confirmation before submitting its server action. */
export function DeleteButton({
  action,
  id,
  message = "Delete this? This can’t be undone.",
  className = "text-ink-400 hover:text-magenta",
  label = "Delete",
}: {
  action: (formData: FormData) => void | Promise<void>;
  id: string;
  message?: string;
  className?: string;
  label?: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className={className}>
        {label}
      </button>
    </form>
  );
}
