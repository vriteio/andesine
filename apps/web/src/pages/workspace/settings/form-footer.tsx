import { Button, Fragment, IconButton, Tooltip } from "@andesine/components";
import { type JSX, type ParentComponent, Suspense } from "solid-js";
import { Dynamic } from "solid-js/web";

interface FormFooterProps {
  loading: boolean;
  disabled?: boolean;
  error?: string;
  /** Wraps the buttons in a Suspense boundary with this fallback. */
  fallback?: JSX.Element;
  onBack(): void;
  onClick(): void;
}

const FormFooter: ParentComponent<FormFooterProps> = (props) => (
  <>
    <div class="flex h-4 w-full items-center justify-center">
      <div class="h-px flex-1 bg-gray-200" />
    </div>
    <Dynamic component={props.fallback ? Suspense : Fragment} fallback={props.fallback}>
      <div class="flex items-center justify-end gap-2">
        <Tooltip content="Go back">
          <IconButton
            icon="i-lucide:chevron-left"
            onClick={props.onBack}
            disabled={props.loading}
          />
        </Tooltip>
        <Dynamic
          component={props.error ? Tooltip : Fragment}
          content={props.error}
          wrapperClass="flex-1"
        >
          <Button
            class="flex w-full flex-1 items-center justify-center gap-1"
            disabled={props.disabled || Boolean(props.error)}
            loading={props.loading}
            onClick={props.onClick}
          >
            {props.children}
          </Button>
        </Dynamic>
      </div>
    </Dynamic>
  </>
);

export { FormFooter };
