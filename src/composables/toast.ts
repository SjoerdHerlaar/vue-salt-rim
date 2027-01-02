import { useToast } from "vue-toast-notification";

// The toast shows its message as HTML, and names in it can be typed by anyone in party mode
function escapeHtml(text: string) {
    // An error without a message gives undefined
    return String(text ?? "").replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}

export function useSaltRimToast() {
    const toast = useToast({
        position: "top",
        type: "default",
        duration: 1500,
        pauseOnHover: true,
    });

    return {
        default: (message: string, options?: Parameters<typeof toast.default>[1]) => toast.default(escapeHtml(message), options),
        error: (message: string, options?: Parameters<typeof toast.error>[1]) => toast.error(escapeHtml(message), options),
    };
}
