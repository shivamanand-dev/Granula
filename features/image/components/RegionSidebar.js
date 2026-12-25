"use client";
import { useState } from "react";
import {
  LockKeyhole,
  Scan,
  Sparkles,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import {
  formatPricePaise,
  parsePricePaise,
} from "@/features/blog-editor/utils/price";
import { parseRegionPrice } from "../utils/pricing";
import { allowedRect } from "../geometry/rectangles";

function Inspector({
  region,
  regions,
  size,
  update,
  serverMode = false,
  geometryEditable = true,
  onPendingChange,
  regionDisabled = false,
}) {
  const rect = region.selection.rect;
  const [values, setValues] = useState({
    x: String(rect.x),
    y: String(rect.y),
    width: String(rect.width),
    height: String(rect.height),
    price:
      region.price_minor === null ? "" : (region.price_minor / 100).toFixed(2),
  });
  const [error, setError] = useState("");
  function save(event) {
    event.preventDefault();
    try {
      const fields = ["x", "y", "width", "height"];
      if (fields.some((field) => !/^\d+$/.test(values[field])))
        throw new Error("Coordinates must be whole numbers.");
      const next = Object.fromEntries(
        fields.map((field) => [field, Number(values[field])]),
      );
      if (!allowedRect(next, regions, size, region.localId))
        throw new Error(
          "The region must fit inside the image without overlapping another region.",
        );
      const price = serverMode
        ? values.price.trim()
          ? parsePricePaise(values.price)
          : null
        : parseRegionPrice(values.price);
      if (!geometryEditable && price === null)
        throw new Error("A published region must remain priced.");
      update(region.localId, {
        ...(geometryEditable
          ? { selection: { kind: "image_region", rect: next } }
          : {}),
        price_minor: price,
      });
      onPendingChange?.(false);
      setError("");
    } catch (problem) {
      setError(problem.message);
    }
  }
  return (
    <form className="image-inspector" onSubmit={save}>
      <h3>Region details</h3>
      <div className="image-fields">
        {["x", "y", "width", "height"].map((field) => (
          <label key={field}>
            {field}
            <input
              value={values[field]}
              disabled={regionDisabled || !geometryEditable}
              inputMode="numeric"
              onChange={(event) => {
                onPendingChange?.(true);
                setValues({ ...values, [field]: event.target.value });
              }}
            />
          </label>
        ))}
      </div>
      <label>
        Price (INR)
        <input
          value={values.price}
          disabled={regionDisabled}
          inputMode="decimal"
          placeholder="Unpriced"
          onChange={(event) => {
            onPendingChange?.(true);
            setValues({ ...values, price: event.target.value });
          }}
        />
      </label>
      {error && (
        <p className="image-field-error" role="alert">
          {error}
        </p>
      )}
      <button className="image-action" type="submit" disabled={regionDisabled}>
        Apply changes
      </button>
    </form>
  );
}
export default function RegionSidebar({
  regions,
  selected,
  setSelected,
  remove,
  size,
  update,
  ai,
  metadata,
  setMetadata,
  serverMode = false,
  geometryEditable = true,
  saveMetadata,
  busy = false,
  uploadRequired = false,
  aiContent,
  onPendingChange,
  regionDisabled = false,
}) {
  const region = regions.find((item) => item.localId === selected);
  const total = regions.reduce((sum, item) => sum + (item.price_minor || 0), 0);
  const invalidCategory =
    metadata.category && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(metadata.category);
  return (
    <aside className="image-sidebar" inert={busy}>
      <div className="image-sidebar-heading">
        <span className="image-sidebar-heading-icon" aria-hidden="true">
          {ai ? <Sparkles size={18} /> : <LockKeyhole size={18} />}
        </span>
        <div>
          <h2>{ai ? "AI Assist" : "Monetized regions"}</h2>
          <p>
            {ai
              ? "Thoughtful suggestions, on your terms"
              : "Make every detail count"}
          </p>
        </div>
      </div>
      {ai ? (
        aiContent || (
          <div className="image-empty image-empty-ai">
            <Sparkles size={20} aria-hidden="true" />
            <p>AI recommendations are currently unavailable.</p>
            <p>You can continue selecting and pricing regions manually.</p>
          </div>
        )
      ) : (
        <>
          <div className="image-metadata">
            <h3>Image details</h3>
            <label>
              Title{" "}
              <input
                maxLength={160}
                required
                disabled={busy || !geometryEditable}
                value={metadata.title}
                placeholder="Add a title"
                onChange={(event) =>
                  setMetadata({ ...metadata, title: event.target.value })
                }
              />
            </label>
            {!metadata.title.trim() && (
              <p className="image-warning">
                <TriangleAlert size={15} aria-hidden="true" />
                {uploadRequired
                  ? "Add a title before uploading your draft."
                  : "Add a title before saving your changes."}
              </p>
            )}
            <label>
              Description{" "}
              <textarea
                maxLength={1000}
                disabled={busy || !geometryEditable}
                value={metadata.description}
                onChange={(event) =>
                  setMetadata({ ...metadata, description: event.target.value })
                }
              />
            </label>
            <label>
              Category slug{" "}
              <input
                maxLength={48}
                disabled={busy || !geometryEditable}
                value={metadata.category}
                placeholder="photography"
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                aria-invalid={!!invalidCategory}
                aria-describedby={
                  invalidCategory ? "image-category-warning" : undefined
                }
                onChange={(event) =>
                  setMetadata({ ...metadata, category: event.target.value })
                }
              />
            </label>
            {invalidCategory && (
              <p
                id="image-category-warning"
                className="image-warning"
                role="status"
              >
                <TriangleAlert size={15} aria-hidden="true" />
                Use lowercase words separated by hyphens.
              </p>
            )}
            <p>Metadata will be public when published. Title is required.</p>
            {saveMetadata && (
              <button
                type="button"
                className="image-action"
                disabled={busy || !geometryEditable}
                onClick={saveMetadata}
              >
                Save metadata
              </button>
            )}
          </div>
          {regions.length === 0 ? (
            <div className="image-empty">
              <span className="image-empty-icon" aria-hidden="true">
                <Scan size={19} />
              </span>
              <p>No monetized regions yet.</p>
              <p>
                {uploadRequired
                  ? "Upload your draft to select and price regions."
                  : "Select an area of your image and assign a price."}
              </p>
            </div>
          ) : (
            <div className="image-region-list">
              {regions.map((item, index) => (
                <div
                  key={item.localId}
                  className={`image-region-row ${selected === item.localId ? "active" : ""}`}
                >
                  <button
                    type="button"
                    onClick={() => setSelected(item.localId)}
                  >
                    Region {String(index + 1).padStart(2, "0")}
                    <span>
                      {item.price_minor === null
                        ? "Unpriced"
                        : formatPricePaise(item.price_minor)}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete region ${index + 1}`}
                    disabled={busy || !geometryEditable}
                    onClick={() => remove(item.localId)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {region && (
            <Inspector
              key={`${region.localId}:${JSON.stringify(region)}`}
              region={region}
              regions={regions}
              size={size}
              update={update}
              serverMode={serverMode}
              geometryEditable={geometryEditable}
              onPendingChange={onPendingChange}
              regionDisabled={regionDisabled}
            />
          )}
          <div className="image-summary">
            <span>
              Total regions <strong>{regions.length}</strong>
            </span>
            <span>
              Priced{" "}
              <strong>
                {regions.filter((item) => item.price_minor !== null).length}
              </strong>
            </span>
            <span>
              Unpriced{" "}
              <strong>
                {regions.filter((item) => item.price_minor === null).length}
              </strong>
            </span>
            <span>
              Combined prices{" "}
              <strong>
                {Number.isSafeInteger(total)
                  ? formatPricePaise(total)
                  : "Unavailable"}
              </strong>
            </span>
          </div>
        </>
      )}
    </aside>
  );
}
