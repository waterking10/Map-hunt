/* On-demand worked examples for the topographic-only practice mode. */
(function () {
  'use strict';

  const lessons = [
    { id: 'tools-key', title: 'Tools and the map key', file: 'tools-key.webm',
      text: 'Choose a tool button to turn it on. Choose the same button again to turn it off. Tools stay where you put them while you pan or zoom the map. Use Key / legend to inspect the sheet’s own symbols. Pan or zoom through the key to read every entry. Match a symbol’s shape, colour and line pattern to that key; symbols can differ between map series.' },
    { id: 'grid-references', title: 'Four- and six-figure grids', file: 'grid-references.webm',
      text: 'Read eastings first, then northings. A four-figure reference names a square using its left easting and bottom northing. For a precise position, turn on Six-figure grid and select the square yourself. The enlargement shows tenths of that actual map square. Estimate across, then up, using the centre of the feature. Turn the grid tool off when finished.' },
    { id: 'distance', title: 'Distance and map scale', file: 'distance.webm',
      text: 'Turn on Ruler. Move its zero to the starting point, then rotate its edge towards the endpoint. Read the map centimetres and apply this sheet’s scale. At 1:25,000, one map centimetre represents 250 metres. At 1:10,000 it represents 100 metres. On the Savanna-la-Mar extract, use the calibrated kilometre scale and one-kilometre grid because the printed paper scale is not visible. The ruler stays correct when the map is zoomed. Turn Ruler off when finished.' },
    { id: 'bearings', title: 'Grid bearings', file: 'bearings.webm',
      text: 'Turn on Protractor. Move its centre onto the starting point and keep 000° aligned with grid north. Drag the red line clockwise to the destination, then read a three-digit grid bearing. Reverse the start and destination only when the question asks for the reverse bearing. Turn Protractor off when finished.' },
    { id: 'gradient', title: 'Gradient and height units', file: 'gradient.webm',
      text: 'Read both elevations and check the sheet’s height unit. Subtract to find the vertical interval. If the heights are in feet, multiply the difference by 0.3048 to convert it to metres. Use Ruler and the map scale to find the horizontal ground distance in metres. Divide horizontal distance by vertical interval and write the gradient as 1:n. Turn Ruler off when finished.' },
    { id: 'interpretation', title: 'Explain map evidence', file: 'interpretation.webm',
      text: 'Read the question carefully and identify the relevant evidence. Closely spaced contours indicate a steep slope; wider spacing indicates gentler relief. Follow watercourses to describe drainage. Compare roads, buildings, contours, land cover and the coast to explain settlement and land use. Give a clear point, support it with a named or located map feature, and explain the connection. Use the key to confirm unfamiliar symbols.' }
  ];
  let dialog, video, playButton, lessonButtons, title, transcript, playRequest = 0, lessonId = lessons[0].id;

  function stopVideo() {
    if (!video) return;
    playRequest++;
    video.pause();
    video.removeAttribute('src');
    video.load();
  }

  function tryPlay() {
    if (!video || !video.getAttribute('src')) return;
    const request = ++playRequest;
    playButton.hidden = true;
    try {
      const result = video.play();
      if (result?.catch) result.catch(() => { if (dialog.open && request === playRequest) playButton.hidden = false; });
    } catch (_) { if (request === playRequest) playButton.hidden = false; }
  }

  function selectLesson(id) {
    const lesson = lessons.find(item => item.id === id) || lessons[0];
    lessonId = lesson.id;
    stopVideo();
    title.textContent = lesson.title;
    transcript.textContent = `Text alternative: ${lesson.text}`;
    lessonButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.lesson === lesson.id)));
    video.setAttribute('src', `assets/tutorials/real-csec/${lesson.file}?v=real-csec-1`);
    video.load();
    tryPlay();
  }

  function createDialog() {
    dialog = document.createElement('dialog');
    dialog.id = 'realCsecTutorialDialog';
    dialog.className = 'real-csec-tutorial-dialog';
    dialog.setAttribute('aria-labelledby', 'realCsecTutorialHeading');
    const heading = document.createElement('h2');
    heading.id = 'realCsecTutorialHeading';
    heading.textContent = 'Real CSEC Practice tutorials';
    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'secondary real-csec-tutorial-close';
    closeButton.textContent = 'Close tutorials';
    closeButton.addEventListener('click', close);
    const intro = document.createElement('p');
    intro.textContent = 'Choose a worked example. Videos use unscored examples on the Marigot sheet, separate from your questions. Check the scale and height units on your own sheet before applying the method.';
    const nav = document.createElement('nav');
    nav.className = 'real-csec-tutorial-choices';
    nav.setAttribute('aria-label', 'Choose a topographic tutorial');
    lessonButtons = lessons.map(lesson => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.lesson = lesson.id;
      button.textContent = lesson.title;
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => selectLesson(lesson.id));
      nav.appendChild(button);
      return button;
    });
    title = document.createElement('h3');
    title.id = 'realCsecTutorialTitle';
    video = document.createElement('video');
    video.id = 'realCsecTutorialVideo';
    video.controls = true;
    video.autoplay = true;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('aria-labelledby', title.id);
    video.addEventListener('playing', () => { playButton.hidden = true; });
    const actions = document.createElement('div');
    actions.className = 'real-csec-tutorial-actions';
    playButton = document.createElement('button');
    playButton.id = 'realCsecTutorialPlay';
    playButton.type = 'button';
    playButton.textContent = 'Play tutorial';
    playButton.hidden = true;
    playButton.addEventListener('click', tryPlay);
    const replay = document.createElement('button');
    replay.id = 'realCsecTutorialReplay';
    replay.type = 'button';
    replay.textContent = 'Replay tutorial';
    replay.addEventListener('click', () => { video.currentTime = 0; tryPlay(); });
    actions.append(playButton, replay);
    transcript = document.createElement('p');
    transcript.className = 'real-csec-tutorial-transcript';
    dialog.append(heading, closeButton, intro, nav, title, video, actions, transcript);
    dialog.addEventListener('cancel', stopVideo);
    dialog.addEventListener('close', stopVideo);
    document.body.appendChild(dialog);
  }

  function open() {
    if (!dialog) createDialog();
    if (!dialog.open) dialog.showModal();
    selectLesson(lessonId);
  }

  function close() {
    stopVideo();
    if (dialog?.open) dialog.close();
  }

  window.RealCsecTutorials = { open, close, lessons: lessons.map(lesson => ({ ...lesson })) };
})();
