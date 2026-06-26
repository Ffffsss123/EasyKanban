export type HomeTabRouteName = 'home' | 'projects' | 'reports' | 'settings';

type MaterialIconName = 'home' | 'folder' | 'bar-chart' | 'settings';

type HomeTabDefinition = {
  name: HomeTabRouteName;
  title: string;
  materialIconName: MaterialIconName;
  sfSymbol: {
    default: string;
    selected: string;
  };
};

export const HOME_TABS = [
  {
    name: 'home',
    title: 'Home',
    materialIconName: 'home',
    sfSymbol: { default: 'house', selected: 'house.fill' },
  },
  {
    name: 'projects',
    title: 'Projects',
    materialIconName: 'folder',
    sfSymbol: { default: 'folder', selected: 'folder.fill' },
  },
  {
    name: 'reports',
    title: 'Reports',
    materialIconName: 'bar-chart',
    sfSymbol: { default: 'chart.bar', selected: 'chart.bar.fill' },
  },
  {
    name: 'settings',
    title: 'Settings',
    materialIconName: 'settings',
    sfSymbol: { default: 'gearshape', selected: 'gearshape.fill' },
  },
] as const satisfies readonly HomeTabDefinition[];
