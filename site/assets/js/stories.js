// One entry per "magic page". To add a page, compile its illustration into a
// .mind file, drop the files into /stories/<id>/ and add an entry here.
window.STORIES = {
  moss: {
    title: "Moss and the Rumbly Storm",
    page: "Page 7",
    feeling: "Big, rumbly angry feelings",
    target: "stories/moss/target.mind",
    video: "stories/moss/moss-page7.mp4",
    poster: "stories/moss/poster.jpg",
    print: "stories/moss/page-7-print.pdf",
    // width / height of the printed illustration (900 x 1200)
    aspect: 0.75,
  },
};

window.getStory = function () {
  const id = new URLSearchParams(location.search).get("story") || "moss";
  return { id, ...(window.STORIES[id] || window.STORIES.moss) };
};
