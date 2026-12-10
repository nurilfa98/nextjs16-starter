"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

function FieldSet({ className, ...props }: React.ComponentProps<"fieldset">) {
  return (
    <fieldset
      data-slot="field-set"
      className={cn(
        "flex flex-col gap-4 has-[>[data-slot=checkbox-group]]:gap-3 has-[>[data-slot=radio-group]]:gap-3",
        className,
      )}
      {...props}
    />
  );
}

function FieldLegend({
  className,
  variant = "legend",
  ...props
}: React.ComponentProps<"legend"> & { variant?: "legend" | "label" }) {
  return (
    <legend
      data-slot="field-legend"
      data-variant={variant}
      className={cn("mb-1.5 font-medium data-[variant=label]:text-sm data-[variant=legend]:text-base", className)}
      {...props}
    />
  );
}

function FieldGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-group"
      className={cn(
        "group/field-group @container/field-group flex w-full flex-col gap-5 data-[slot=checkbox-group]:gap-3 *:data-[slot=field-group]:gap-4",
        className,
      )}
      {...props}
    />
  );
}

const fieldVariants = cva("group/field flex w-full gap-2 data-[invalid=true]:text-destructive", {
  variants: {
    orientation: {
      vertical: "flex-col *:w-full [&>.sr-only]:w-auto",
      horizontal:
        "flex-row items-center has-[>[data-slot=field-content]]:items-start *:data-[slot=field-label]:flex-auto has-[>[data-slot=field-content]]:[&>[role=checkbox],[role=radio]]:mt-px",
      responsive:
        "flex-col *:w-full @md/field-group:flex-row @md/field-group:items-center @md/field-group:*:w-auto @md/field-group:has-[>[data-slot=field-content]]:items-start @md/field-group:*:data-[slot=field-label]:flex-auto [&>.sr-only]:w-auto @md/field-group:has-[>[data-slot=field-content]]:[&>[role=checkbox],[role=radio]]:mt-px",
    },
  },
  defaultVariants: {
    orientation: "vertical",
  },
});

// Validasi isian wajib/format di browser, tanpa gelembung bawaan browser (berbahasa Inggris dan
// salah posisi untuk isian tersembunyi milik SearchSelect/OptionSelect/DatePicker):
// - Saat form dikirim, isian yang tidak lolos `required`, `minLength`, `type="email"`, dst.
//   mendapat pesan merah di bawahnya ("Wajib diisi") dan isian pertama difokuskan.
// - Pesan hilang sendiri begitu isiannya benar, atau saat form di-reset.
// - Pesan tampil lewat <FieldError> di dalam Field; bila tidak ada, Field menampilkannya sendiri.
// - Label isian yang `required` otomatis diberi tanda * merah (lihat FieldLabel).

type FormControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const FieldValidationContext = createContext<{ error: string | null; registerErrorSlot: () => () => void } | null>(
  null,
);

function validationMessage(control: FormControl) {
  const { validity } = control;
  if (validity.valueMissing) return "Wajib diisi";
  if (validity.typeMismatch) return control.type === "email" ? "Format email tidak valid" : "Format tidak valid";
  if (validity.tooShort && "minLength" in control) return `Minimal ${control.minLength} karakter`;
  if (validity.tooLong && "maxLength" in control) return `Maksimal ${control.maxLength} karakter`;
  if (validity.rangeUnderflow && "min" in control) return `Minimal ${control.min}`;
  if (validity.rangeOverflow && "max" in control) return `Maksimal ${control.max}`;
  if (validity.patternMismatch) return control.title || "Format tidak sesuai";
  if (validity.customError) return control.validationMessage;
  return "Isian tidak valid";
}

const FOCUSABLE =
  'input:not([type=hidden]):not([tabindex="-1"]):not([aria-hidden=true]), textarea:not([tabindex="-1"]), select:not([tabindex="-1"]), button:not([tabindex="-1"])';

const isVisible = (element: Element) => element.getClientRects().length > 0;

// Semua event invalid satu kali kirim terjadi dalam satu task: hanya yang pertama difokuskan.
let focusedThisRound = false;

function focusInvalid(field: HTMLElement, control: FormControl) {
  if (focusedThisRound) return;
  focusedThisRound = true;
  setTimeout(() => (focusedThisRound = false));
  // Isian tersembunyi (nilai SearchSelect/DatePicker) → fokus ke kotak yang terlihat.
  const usable = control.tabIndex >= 0 && control.getAttribute("aria-hidden") !== "true" && isVisible(control);
  const target = usable
    ? control
    : [...field.querySelectorAll<HTMLElement>(FOCUSABLE)].find((element) => isVisible(element));
  target?.focus({ preventScroll: true });
  (target ?? field).scrollIntoView({ block: "center" });
}

const WATCHED_EVENTS = ["input", "change", "click", "keyup", "focusout"] as const;

function Field({
  className,
  orientation = "vertical",
  ref,
  children,
  "data-invalid": invalidProp,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof fieldVariants> & { "data-invalid"?: boolean | "true" | "false" }) {
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorSlots, setErrorSlots] = useState(0);

  useEffect(() => {
    const field = nodeRef.current;
    if (!field) return;
    let control: FormControl | null = null;
    let frame = 0;

    // Dicek setelah React selesai menggambar, karena nilai isian tersembunyi baru berubah sesudahnya.
    const recheck = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!control) return;
        if (control.isConnected && !control.validity.valid) setError(validationMessage(control));
        else clear();
      });
    };
    const clear = () => {
      control = null;
      setError(null);
      for (const type of WATCHED_EVENTS) document.removeEventListener(type, recheck, true);
      document.removeEventListener("reset", clear, true);
    };
    const onInvalid = (event: Event) => {
      const target = event.target as FormControl;
      if (target.closest("[data-slot=field]") !== field) return; // milik Field di dalamnya
      event.preventDefault();
      if (!control) {
        // Pilihan dari popup (di luar Field) juga dihitung, jadi dipantau di document.
        for (const type of WATCHED_EVENTS) document.addEventListener(type, recheck, true);
        document.addEventListener("reset", clear, true);
      }
      control = target;
      setError(validationMessage(target));
      focusInvalid(field, target);
    };

    field.addEventListener("invalid", onInvalid, true);
    return () => {
      field.removeEventListener("invalid", onInvalid, true);
      cancelAnimationFrame(frame);
      clear();
    };
  }, []);

  const registerErrorSlot = useCallback(() => {
    setErrorSlots((count) => count + 1);
    return () => setErrorSlots((count) => count - 1);
  }, []);
  const validation = useMemo(() => ({ error, registerErrorSlot }), [error, registerErrorSlot]);
  const invalid = invalidProp === true || invalidProp === "true" || !!error;

  return (
    <FieldValidationContext value={validation}>
      <div
        ref={(node) => {
          nodeRef.current = node;
          if (typeof ref === "function") return ref(node);
          if (ref) ref.current = node;
        }}
        role="group"
        data-slot="field"
        data-orientation={orientation}
        data-invalid={invalid}
        className={cn(fieldVariants({ orientation }), className)}
        {...props}
      >
        {children}
        {error && errorSlots === 0 && (
          <div role="alert" data-slot="field-error" className="text-sm font-normal text-destructive">
            {error}
          </div>
        )}
      </div>
    </FieldValidationContext>
  );
}

function FieldContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-content"
      className={cn("group/field-content flex flex-1 flex-col gap-0.5 leading-snug", className)}
      {...props}
    />
  );
}

function FieldLabel({ className, ...props }: React.ComponentProps<typeof Label>) {
  return (
    <Label
      data-slot="field-label"
      className={cn(
        "group/field-label peer/field-label flex w-fit gap-2 leading-snug group-data-[disabled=true]/field:opacity-50 has-data-checked:border-primary/30 has-data-checked:bg-primary/5 has-[>[data-slot=field]]:rounded-lg has-[>[data-slot=field]]:border has-[>[data-slot=field]]:not-has-[:disabled,[data-disabled]]:hover:bg-muted/50 has-[>[data-slot=field]]:has-[:focus-visible]:border-ring has-[>[data-slot=field]]:has-[:focus-visible]:ring-3 has-[>[data-slot=field]]:has-[:focus-visible]:ring-ring/50 *:data-[slot=field]:p-2.5 dark:has-data-checked:border-primary/20 dark:has-data-checked:bg-primary/10",
        "has-[>[data-slot=field]]:w-full has-[>[data-slot=field]]:flex-col",
        // Tanda * merah untuk isian wajib.
        "group-has-[:required]/field:after:-ml-1.5 group-has-[:required]/field:after:text-destructive group-has-[:required]/field:after:content-['*']",
        className,
      )}
      {...props}
    />
  );
}

function FieldTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-label"
      className={cn(
        "flex w-fit items-center gap-2 text-sm font-medium group-data-[disabled=true]/field:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

function FieldDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="field-description"
      className={cn(
        "text-left text-sm leading-normal font-normal text-muted-foreground group-has-data-horizontal/field:text-balance [[data-variant=legend]+&]:-mt-1.5",
        "last:mt-0 nth-last-2:-mt-1",
        "[&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary",
        className,
      )}
      {...props}
    />
  );
}

function FieldSeparator({
  children,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  children?: React.ReactNode;
}) {
  return (
    <div
      data-slot="field-separator"
      data-content={!!children}
      className={cn("relative -my-2 h-5 text-sm group-data-[variant=outline]/field-group:-mb-2", className)}
      {...props}
    >
      <Separator className="absolute inset-0 top-1/2" />
      {children && (
        <span
          className="relative mx-auto block w-fit bg-background px-2 text-muted-foreground"
          data-slot="field-separator-content"
        >
          {children}
        </span>
      )}
    </div>
  );
}

function FieldError({
  className,
  children,
  errors,
  ...props
}: React.ComponentProps<"div"> & {
  errors?: Array<{ message?: string } | undefined>;
}) {
  const validation = useContext(FieldValidationContext);
  const registerErrorSlot = validation?.registerErrorSlot;
  const clientError = validation?.error;
  useEffect(() => registerErrorSlot?.(), [registerErrorSlot]);

  const content = useMemo(() => {
    if (children) {
      return children;
    }

    if (!errors?.length) {
      return clientError ?? null;
    }

    const uniqueErrors = [...new Map(errors.map((error) => [error?.message, error])).values()];

    if (uniqueErrors?.length == 1) {
      return uniqueErrors[0]?.message;
    }

    return (
      <ul className="ml-4 flex list-disc flex-col gap-1">
        {uniqueErrors.map((error, index) => error?.message && <li key={index}>{error.message}</li>)}
      </ul>
    );
  }, [children, errors, clientError]);

  if (!content) {
    return null;
  }

  return (
    <div
      role="alert"
      data-slot="field-error"
      className={cn("text-sm font-normal text-destructive", className)}
      {...props}
    >
      {content}
    </div>
  );
}

export {
  Field,
  FieldLabel,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldContent,
  FieldTitle,
};
