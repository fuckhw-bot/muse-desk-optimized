package cc.musedesk.android;

/**
 * Pure window-inset arithmetic (no Android deps, unit-tested by
 * PureLogicTest). The IME inset already spans the navigation-bar area
 * (it is measured from the bottom edge of the window to the top of the
 * keyboard), so nav + IME must never be added together: total bottom
 * clearance is max(nav, ime), split as root padding = ime plus an extra
 * bottom-bar padding of max(0, nav - ime). Adding both would double-pad
 * and float the chat composer / tab bar above the keyboard.
 */
final class InsetMath {
    private InsetMath() { }

    /** Extra bottom padding for a bottom bar sitting inside a root whose
     *  bottom padding already equals the IME inset. */
    static int bottomBarExtra(int navInsetBottom, int imeInsetBottom) {
        return Math.max(0, Math.max(0, navInsetBottom)
                - Math.max(0, imeInsetBottom));
    }

    /** Bottom padding for a bottom-anchored sheet/dialog whose window is
     *  edge-to-edge: its own base padding plus whichever of the nav bar
     *  or the keyboard currently occupies the bottom edge. */
    static int sheetBottomPadding(int basePadding, int navInsetBottom,
                                  int imeInsetBottom) {
        return Math.max(0, basePadding)
                + Math.max(Math.max(0, navInsetBottom),
                        Math.max(0, imeInsetBottom));
    }

    /** Screen translationY during an IME animation. The layout
     *  keeps the start-of-animation bottom padding (root padding =
     *  start IME), so translating by start-current puts the screen
     *  bottom exactly at the keyboard top at every frame without
     *  resizing the WebView; the final padding (one resize) is
     *  applied when the animation ends and translation returns
     *  to 0. Opening: negative (up). Closing: positive (down). */
    static int imeTranslationY(int imeStartBottom, int imeCurrentBottom) {
        return Math.max(0, imeStartBottom)
                - Math.max(0, imeCurrentBottom);
    }
}
