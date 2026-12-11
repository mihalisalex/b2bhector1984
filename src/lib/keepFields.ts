import { startTransition } from "react";

/**
 * `<form onSubmit={keepFields(action)}>` instead of `<form action={action}>`. On a page a shop
 * sees, pass BOTH: `action` is what covers a press before the page has finished loading (without
 * it the browser would put the fields, passwords included, in the address).
 *
 * React empties a form's fields after every action, including one that came back with an error,
 * so one missing field cost everything else that had been typed. Use this on any form someone
 * stays on after saving.
 */
export function keepFields(action: (formData: FormData) => void) {
  return (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const formData = new FormData(event.currentTarget, submitter);
    startTransition(() => action(formData));
  };
}
