const isPlainPrimaryClick = (event: MouseEvent): boolean =>
  event.button === 0 &&
  !event.altKey &&
  !event.ctrlKey &&
  !event.metaKey &&
  !event.shiftKey;

export { isPlainPrimaryClick };
