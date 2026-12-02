export default function decorate(block) {
  const cols = [...block.firstElementChild.children];
  block.classList.add(`column-${cols.length}-cols`);

  [...block.children].forEach((row) => {
    [...row.children].forEach((col) => {
      const picture = col.querySelector('picture');
      if (picture) {
        const pictureWrapper = picture.closest('div');
        if (pictureWrapper && pictureWrapper.children.length === 1) {
          pictureWrapper.classList.add('column-img-col');
        }
      }
    });
  });
}
