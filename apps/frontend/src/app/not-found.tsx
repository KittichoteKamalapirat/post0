// The 404 for URLs that match no route. This app has one root layout per route
// group and no app/layout.tsx, so Next wraps this page in its built-in
// <html>/<body> and the stylesheet has to be imported here. A notFound() thrown
// inside the (app) group uses (app)/not-found.tsx, under that group's layout.
import './global.scss';
import { NotFoundComponent } from '@post0/frontend/components/layout/not-found.component';

export default NotFoundComponent;
