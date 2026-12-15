import * as React from "react";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  wrapperClassName?: string;
}

/**
 * Standardized multiline text input matching Cadenza `Input` surface, border,
 * focus ring, and label/error accessibility conventions.
 */
export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      className = "",
      wrapperClassName = "",
      label,
      hint,
      error,
      id,
      rows = 3,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const textareaId = id ?? generatedId;

    return (
      <div className={`w-full space-y-1.5 ${wrapperClassName}`.trim()}>
        {label ? (
          <label
            htmlFor={textareaId}
            className="block text-sm font-medium text-foreground"
          >
            {label}
          </label>
        ) : null}

        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          className={`w-full rounded-xl border bg-surface-2 px-3.5 py-2.5 text-sm text-foreground transition-colors placeholder:text-muted/70 focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-background focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
            error
              ? "border-danger focus-visible:ring-danger"
              : "border-border-strong/20 hover:border-border-strong/40"
          } ${className}`.trim()}
          aria-invalid={Boolean(error)}
          aria-describedby={
            error
              ? `${textareaId}-err`
              : hint
                ? `${textareaId}-hint`
                : undefined
          }
          {...props}
        />

        {error ? (
          <p
            id={`${textareaId}-err`}
            className="text-xs font-medium text-danger"
            role="alert"
          >
            {error}
          </p>
        ) : hint ? (
          <p id={`${textareaId}-hint`} className="text-xs text-muted">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);
Textarea.displayName = "Textarea";
