import { createMockKompleteFlowApiClient } from '@/demo/mock-client';
import { createDemoSeed } from '@/demo/demo-data';

describe('createMockKompleteFlowApiClient', () => {
  it('creates new items with an empty description by default', async () => {
    const seed = createDemoSeed();
    const client = createMockKompleteFlowApiClient(seed);
    const companyId = seed.companies[0]!.company.id;
    const projectId = seed.projectsByCompany[companyId]![0]!.id;

    const item = await client.createItem('acc_test', projectId, 'New item');

    expect(item.description_text).toBe('');
    expect(item.description_json).toBe('{"type":"doc","content":[]}');
  });

  it('rejects removing admin access from the last admin', async () => {
    const seed = createDemoSeed();
    const client = createMockKompleteFlowApiClient(seed);
    const companyId = seed.companies[0]!.company.id;
    const adminId = seed.currentUser.id;

    await expect(client.updateCompanyMemberRole('acc_test', companyId, adminId, 'user')).rejects.toMatchObject({
      status: 409,
    });
  });

  it('rejects demoting a project owner', async () => {
    const seed = createDemoSeed();
    const companyId = seed.companies[0]!.company.id;
    seed.currentUser = {
      id: 'usr_admin_000004',
      username: 'company-admin',
      display_name: 'Casey Admin',
      email: 'casey-admin@example.com',
    };
    seed.companies = [{ company: seed.companies[0]!.company, role: 'admin' }];
    seed.companyMembersByCompany[companyId] = [
      ...(seed.companyMembersByCompany[companyId] ?? []),
      {
        company_id: companyId,
        user_id: seed.currentUser.id,
        role: 'admin',
        username: seed.currentUser.username,
        display_name: seed.currentUser.display_name,
        email: seed.currentUser.email,
      },
    ];
    const client = createMockKompleteFlowApiClient(seed);

    await expect(
      client.updateProjectMemberRole(
        'acc_test',
        'prj_000001',
        'usr_000001',
        'member',
      ),
    ).rejects.toMatchObject({
      status: 403,
    });
  });

  it('handles demo invite flows locally without a live access token', async () => {
    const seed = createDemoSeed();
    const client = createMockKompleteFlowApiClient(seed);
    const companyId = seed.companies[0]!.company.id;
    const projectId = seed.projectsByCompany[companyId]![0]!.id;

    await client.createCompanyInvitation('', companyId, {
      email: 'new-company-user@example.com',
      role: 'user',
    });
    await client.createProjectInvitation('', projectId, {
      email: 'new-project-manager@example.com',
      role: 'manager',
    });

    await expect(
      client.listCompanyMembers('', companyId, {
        query: 'new-company-user@example.com',
      }),
    ).resolves.toMatchObject({
      members: [
        expect.objectContaining({
          email: 'new-company-user@example.com',
          role: 'user',
        }),
      ],
    });
    await expect(client.getProject('', projectId)).resolves.toMatchObject({
      members: expect.arrayContaining([
        expect.objectContaining({
          email: 'new-project-manager@example.com',
          role: 'manager',
        }),
      ]),
    });
  });

  it('renames, archives, restores, and deletes demo projects locally', async () => {
    const seed = createDemoSeed();
    const client = createMockKompleteFlowApiClient(seed);
    const companyId = seed.companies[0]!.company.id;
    const projectId = seed.projectsByCompany[companyId]![0]!.id;

    await expect(
      client.updateProject('acc_test', projectId, {
        name: '   ',
      }),
    ).rejects.toMatchObject({
      status: 400,
    });

    await expect(
      client.updateProject('acc_test', projectId, {
        name: ' Renamed Launch ',
      }),
    ).resolves.toMatchObject({
      id: projectId,
      name: 'Renamed Launch',
    });

    await expect(
      client.updateProject('acc_test', projectId, {
        archived: true,
      }),
    ).resolves.toMatchObject({
      id: projectId,
      archived_at: expect.any(String),
    });
    await expect(client.listProjects('acc_test', companyId)).resolves.not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: projectId })]),
    );
    await expect(
      client.listProjects('acc_test', companyId, { archived: true }),
    ).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: projectId })]),
    );

    await expect(
      client.updateProject('acc_test', projectId, {
        archived: false,
      }),
    ).resolves.toMatchObject({
      id: projectId,
      archived_at: null,
    });

    await client.deleteProject('acc_test', projectId);

    await expect(client.getProject('acc_test', projectId)).rejects.toMatchObject({
      status: 404,
    });
    await expect(client.listProjects('acc_test', companyId)).resolves.not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: projectId })]),
    );
  });
});
