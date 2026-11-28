import italian from '../../src/openings/data/italian.json';
import e5 from '../../src/openings/data/e5.json';
import qgd from '../../src/openings/data/qgd.json';

/** The three default openings in the shape of the former single repertoire file. */
const data = { whitePlan: italian.rootPlan, white: italian.tree, black: [...e5.tree, ...qgd.tree] };
export default data;
