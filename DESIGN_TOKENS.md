# Color and gradient tokens

The landing page loads the design tokens globally through `app/globals.css`.
The project uses Tailwind CSS 4 and keeps its CSS-first configuration.

- `styles/colors.css` contains the primitive palette. Each value comes from the
  existing interface, including the alpha colors used by shadows and overlays.
  The hexadecimal suffixes distinguish close, intentionally different colors;
  shorthand and opaque white values are shared where they are equivalent.
- `styles/theme.css` maps semantic roles to those primitives. Common roles such
  as `--background-primary`, `--text-secondary`, `--border-default`,
  `--brand-primary`, and `--focus-ring` can be reused throughout the app.
  Context-specific roles preserve subtle differences in the existing interface.
- `styles/gradients.css` defines the existing hero glow, intelligence glow,
  creator and reader surfaces, and layered closing gradient. Gradient stops
  use primitives, and the complete gradient can be overridden as a unit.

Use semantic tokens in CSS instead of raw color values:

```css
.example {
  background: var(--background-surface);
  color: var(--text-primary);
  border: 1px solid var(--border-default);
}
```

Tailwind utilities are mapped through `@theme inline` in `styles/theme.css`:

```jsx
<div className="bg-surface text-primary border-default hover:text-brand">
  Content
</div>
```

Other available utilities include `bg-page`, `text-secondary`, and
`text-muted`. Standard Tailwind opacity modifiers and variants remain available.
For a dynamic inline style, use a semantic variable, for example
`style={{ color: "var(--brand-primary)" }}`. Prefer a class when possible.

To add a color, first add its exact value once to `styles/colors.css`, then
map a purpose-based semantic token to it in `styles/theme.css`. Expose it with
`@theme inline` only if a Tailwind utility is useful. Add reusable gradients to
`styles/gradients.css`; avoid placing gradient definitions in components.

A future theme can override semantic variables on a theme selector or a nested
scope without changing primitives. Override a `--gradient-*` variable as a
whole when a theme requires a different gradient. No alternative theme is
currently enabled.

The unused Next.js and Vercel starter SVGs in `public/` retain their embedded
colors because they are standalone assets. Photographs and the existing favicon
are also asset exceptions. `transparent` is centralized as a primitive so that
existing overlays, borders, and gradient stops retain their exact behavior.
