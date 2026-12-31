/**
 * What someone is making, for the screen with the recipe. It is kept in the browser history, so it survives
 * a reload: otherwise someone would have to tap "I'm making this" again, and the stock would go down twice.
 */
export interface MadeDrink {
    /** Null when nothing was taken from the stock */
    changeId: string | null;
    drinks: number;
    ingredients: { name: string; amount: string; note: string | null }[];
}

export function getMadeDrink(): MadeDrink | null {
    return window.history.state?.madeDrink ?? null;
}
