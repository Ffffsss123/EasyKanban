import { useLocalSearchParams, useRouter } from 'expo-router';

import { ItemDetailScreen } from '@/features/project/item-detail-screen';

export default function ItemRoute() {
  const { itemId, projectId } = useLocalSearchParams<{ itemId: string; projectId: string }>();
  const router = useRouter();

  const goBackToProject = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace({
      pathname: '/project/[projectId]',
      params: { projectId },
    });
  };

  return (
    <ItemDetailScreen
      itemId={itemId}
      onBack={goBackToProject}
      projectId={projectId}
    />
  );
}
