import './style.css'
import { createTheatre } from './scene.js'
import { SEAT_COUNTS } from './seating.js'

const app = document.getElementById('app')
const canvas = document.getElementById('scene')
const selectionPanel = document.getElementById('selection-panel')
const selectionLabel = document.getElementById('selection-label')
const selectedSeat = document.getElementById('selected-seat')
const selectedCount = document.getElementById('selected-count')
const selectionNote = document.getElementById('selection-note')
const selectedList = document.getElementById('selected-list')
const clearButton = document.getElementById('clear-selection')
const multiToggle = document.getElementById('multi-toggle')
const viewButtons = [...document.querySelectorAll('[data-view]')]

// Counts always come from the same seat list that builds the 3D model.
document.querySelectorAll('[data-count="total"]').forEach((element) => {
  element.textContent = String(SEAT_COUNTS.total)
})
document.querySelectorAll('[data-count="first-class"]').forEach((element) => {
  element.textContent = String(SEAT_COUNTS.firstClass)
})
document.querySelectorAll('[data-count="box"]').forEach((element) => {
  element.textContent = String(SEAT_COUNTS.box)
})

let multiSelect = false
let currentSeats = []

function seatLabel(seat) {
  return `${seat.sectionLabel} · Row ${seat.row} · Seat ${seat.number}`
}

function setActiveView(name) {
  for (const button of viewButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.view === name))
  }
}

function showSelection(seats) {
  currentSeats = seats
  const count = seats.length
  const multi = count > 1

  selectionLabel.textContent = multi ? 'Selected seats' : 'Selected seat'
  selectedCount.textContent = `${count} selected`
  selectedCount.classList.toggle('is-active', count > 0)
  selectedList.hidden = !multi
  selectedList.replaceChildren(
    ...(multi
      ? seats.map((seat) => {
          const item = document.createElement('li')
          item.textContent = seatLabel(seat)
          return item
        })
      : []),
  )
  app.classList.toggle('has-multi', multi)

  if (count === 0) {
    selectionPanel.classList.remove('has-seat')
    selectedSeat.textContent = 'None yet'
    selectionNote.textContent = multiSelect
      ? 'Multi-select is on. Click seats to add them.'
      : 'Click any seat on the model.'
    clearButton.hidden = true
    return
  }

  selectionPanel.classList.add('has-seat')
  selectedSeat.textContent = multi ? `${count} seats selected` : seatLabel(seats[0])
  if (multiSelect) {
    selectionNote.textContent = 'Click seats to add or remove them.'
  } else if (multi) {
    selectionNote.textContent = 'Click one seat to keep only it. Shift-click to add more.'
  } else {
    selectionNote.textContent = 'Click another seat to move the highlight. Shift-click to add seats.'
  }
  clearButton.hidden = false
}

clearButton.hidden = true

let theatre
try {
  theatre = createTheatre(canvas, {
    onSelect: showSelection,
    onReady() {
      app.classList.remove('is-error')
      app.classList.add('is-ready')
    },
    onViewOrbit() {
      setActiveView(null)
    },
  })
} catch (error) {
  console.error(error)
  app.classList.add('is-error')
  const loader = document.querySelector('.loader')
  if (loader) {
    loader.innerHTML = `
      <div class="loader-inner loader-error">
        <strong>The 3D view could not start.</strong>
        <span>This page needs WebGL in your browser. Try a newer browser or enable hardware acceleration.</span>
      </div>
    `
  }
}

for (const button of viewButtons) {
  button.addEventListener('click', () => {
    if (!theatre) return
    const view = button.dataset.view
    theatre.setView(view)
    setActiveView(view)
  })
}

multiToggle.addEventListener('click', () => {
  multiSelect = !multiSelect
  multiToggle.setAttribute('aria-pressed', String(multiSelect))
  theatre?.setMultiSelect(multiSelect)
  showSelection(currentSeats)
})

clearButton.addEventListener('click', () => {
  theatre?.clearSelection()
})

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && selectionPanel.classList.contains('has-seat')) {
    theatre?.clearSelection()
  }
})
