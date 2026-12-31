"use client";

import { watchErrors } from "./errorReport";

watchErrors(); // as soon as the file loads, so an error while the page starts is caught as well

/** Shows nothing. On the customer, lari, owner and admin apps; the rating pages don't have it. */
export default function ErrorWatch() {
  return null;
}
