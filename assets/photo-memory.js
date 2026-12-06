const caption = document.getElementById("photo-memory");
const date = caption.querySelector("time");
const place = caption.querySelector("span");

function formatDate(value) {
  const [year, month, day] = value.split("-");
  return `${year}年${Number(month)}月${Number(day)}日`;
}

document.addEventListener("photo-memory-change", ({ detail }) => {
  const { capturedOn, locality } = detail ?? {};
  const hasDate = Boolean(capturedOn);
  const hasPlace = Boolean(locality);

  date.hidden = !hasDate;
  date.textContent = hasDate ? formatDate(capturedOn) : "";
  if (hasDate) {
    date.dateTime = capturedOn;
  } else {
    date.removeAttribute("datetime");
  }

  place.hidden = !hasPlace;
  place.textContent = locality ?? "";
  caption.toggleAttribute("data-visible", hasDate || hasPlace);
});
