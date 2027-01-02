// @vitest-environment jsdom
import { expect, test } from "vitest";
import { useSaltRimToast } from "@/composables/toast";

test("shows names as text, not as HTML", () => {
    useSaltRimToast().default('<img src="x" onerror="alert(1)"> & gin');

    const message = document.querySelector(".v-toast__text")!;
    expect(message.children).toHaveLength(0);
    expect(message.textContent).toBe('<img src="x" onerror="alert(1)"> & gin');
});
