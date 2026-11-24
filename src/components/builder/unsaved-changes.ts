"use client";

/**
 * Unsaved-changes guard for in-app navigation.
 *
 * `beforeunload` only covers reloads and closing the tab. Client-side
 * navigations (the builder's back arrow, sidebar items, chat history) go
 * through `<Link onNavigate>`, which can cancel a navigation with
 * `event.preventDefault()`.
 *
 * The builder publishes its dirty flag here and links call `confirmLeave`.
 * A plain module variable is enough: the flag is read at click time, so
 * nothing has to re-render when it changes.
 */

let unsaved = false;

/** Called by the builder whenever its "unsaved changes" state changes. */
export function setUnsavedChanges(value: boolean) {
  unsaved = value;
}

/** Use as `<Link onNavigate={confirmLeave}>`: asks before leaving a builder with unsaved edits. */
export function confirmLeave(event: { preventDefault: () => void }) {
  if (unsaved && !window.confirm("You have unsaved changes on the canvas. Leave without saving?")) {
    event.preventDefault();
  }
}
