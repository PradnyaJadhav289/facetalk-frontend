export default function KeyboardGrid({ layout, currentRow, currentColumn, onChoose, disabled = false }) {
  return (
    <div className="keyboard-grid" role="grid" aria-label="Virtual keyboard">
      {layout.map((row, rowIndex) => (
        <div className="keyboard-row" role="row" key={`row-${rowIndex}`}>
          {row.map((character, columnIndex) => {
            const selected = rowIndex === currentRow && columnIndex === currentColumn;
            return (
              <button
                className={`keycap${selected ? " keycap-selected" : ""}`}
                type="button"
                role="gridcell"
                aria-selected={selected}
                aria-label={`${character}${selected ? ", highlighted" : ""}`}
                key={`${character}-${rowIndex}-${columnIndex}`}
                onClick={() => onChoose(rowIndex, columnIndex)}
                disabled={disabled}
              >
                {character}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
