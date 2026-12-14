import { TUTORIALS } from '../learn/tutorials';

/** The landing page's learn section: one line per tutorial, linking into it. */
const list = document.getElementById('learn-list');
if (list) {
  TUTORIALS.forEach((t, i) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = `./examples/tutorial.html?t=${t.id}`;
    const n = document.createElement('span');
    n.textContent = `${i + 1}. `;
    const title = document.createElement('strong');
    title.textContent = t.title;
    const about = document.createElement('span');
    about.textContent = ` · ${t.minutes} min · ${t.topics.slice(0, 3).join(', ')}`;
    a.append(n, title, about);
    li.append(a);
    list.append(li);
  });
}
