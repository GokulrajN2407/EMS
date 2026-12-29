import React, { useEffect, useState, useMemo } from 'react';
import API from '../services/api';
import {
  Trophy,
  Award,
  Search,
  Users,
  ShieldCheck,
  UserCheck
} from 'lucide-react';

const DEFAULT_HEAD_MAP = {
  'sales and marketing': 'P.GANGA',
  'market and account': 'P.GANGA',
  'coi (center of information)': 'S Raja & Gokulnath R D',
  coi: 'S Raja & Gokulnath R D',
  'software development': 'Sankarganesh Rathinavel',
  it: 'Sankarganesh Rathinavel'
};

const DEFAULT_TEAM_LEADER_MAP = {
  'coi (center of information)': 'Srimathi',
  coi: 'Srimathi'
};

const norm = (s = '') => String(s).trim().toLowerCase();

const getPhotoUrl = (emp, backendOrigin) => {
  const raw = emp?.profilePhoto || emp?.photo || emp?.avatar || '';
  if (!raw) return null;
  if (raw.startsWith('http') || raw.startsWith('data:')) return raw;
  return `${backendOrigin}${raw}`;
};

const PerformanceLeaderboard = () => {
  const [leaderboard, setLeaderboard] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');

  useEffect(() => {
    const fetchAll = async () => {
      try {
        setLoading(true);
        const [lbRes, deptRes, taskRes] = await Promise.all([
          API.get('/performance/leaderboard'),
          API.get('/departments').catch(() => ({ data: [] })),
          API.get('/tasks').catch(() => ({ data: [] }))
        ]);
        const lbData = Array.isArray(lbRes.data) ? lbRes.data : lbRes.data?.data || [];
        const deptData = deptRes.data?.data || deptRes.data || [];
        const taskData = Array.isArray(taskRes.data) ? taskRes.data : taskRes.data?.data || [];
        setLeaderboard(lbData);
        setDepartments(Array.isArray(deptData) ? deptData : []);
        setTasks(taskData);
      } catch (err) {
        console.error('Failed to load team board', err);
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
  }, []);

  const backendOrigin = (API.defaults.baseURL || '').replace(/\/api\/?$/, '');

  const teams = useMemo(() => {
    const map = new Map();

    // Seed from departments with a head or active members
    departments.forEach((d) => {
      const key = norm(d.name);
      if (!key) return;
      map.set(key, {
        name: d.name,
        headName: d.head || DEFAULT_HEAD_MAP[key] || '',
        teamLeaderName: d.teamLeader || DEFAULT_TEAM_LEADER_MAP[key] || '',
        members: []
      });
    });

    leaderboard.forEach((emp) => {
      const deptName = emp.department || 'Unassigned';
      const key = norm(deptName);
      if (!map.has(key)) {
        map.set(key, {
          name: deptName,
          headName: DEFAULT_HEAD_MAP[key] || '',
          teamLeaderName: DEFAULT_TEAM_LEADER_MAP[key] || '',
          members: []
        });
      }
      map.get(key).members.push(emp);
    });

    const list = Array.from(map.values())
      .map((team) => {
        const headEmp =
          leaderboard.find((e) => norm(e.name) === norm(team.headName)) ||
          team.members.find((e) => norm(e.name) === norm(team.headName)) ||
          null;
        const leaderEmp = team.teamLeaderName
          ? leaderboard.find((e) => norm(e.name) === norm(team.teamLeaderName)) || null
          : null;

        const regularMembers = team.members
          .filter(
            (m) =>
              (!team.headName || norm(m.name) !== norm(team.headName)) &&
              (!team.teamLeaderName || norm(m.name) !== norm(team.teamLeaderName))
          );

        const completedTeamTasks = tasks.filter(
          (t) =>
            t.status === 'Completed' &&
            (norm(t.department) === norm(team.name) ||
              norm(t.assignedTo?.department) === norm(team.name))
        );
        const totalTeamPoints = completedTeamTasks.reduce(
          (sum, t) => sum + (Number(t.points) || 0),
          0
        );
        const totalMemberCount = team.members.length;

        return {
          ...team,
          headEmp,
          leaderEmp,
          regularMembers,
          totalTeamPoints,
          totalMemberCount,
          completedCount: completedTeamTasks.length
        };
      })
      .filter((t) => t.totalMemberCount > 0 || t.headName);

    // Filter by search & department dropdown
    const q = searchTerm.trim().toLowerCase();
    const filtered = list.filter((team) => {
      const matchesDept = departmentFilter === 'All' || team.name === departmentFilter;
      if (!matchesDept) return false;
      if (!q) return true;
      if (team.name.toLowerCase().includes(q)) return true;
      if (team.headName.toLowerCase().includes(q)) return true;
      if (team.teamLeaderName.toLowerCase().includes(q)) return true;
      return team.members.some(
        (m) =>
          (m.name || '').toLowerCase().includes(q) ||
          (m.employeeId || '').toLowerCase().includes(q)
      );
    });

    return filtered.sort((a, b) => b.totalTeamPoints - a.totalTeamPoints || b.totalMemberCount - a.totalMemberCount);
  }, [leaderboard, departments, tasks, searchTerm, departmentFilter]);

  const deptNames = useMemo(() => {
    const set = new Set();
    departments.forEach((d) => d.name && set.add(d.name));
    leaderboard.forEach((e) => e.department && set.add(e.department));
    return Array.from(set);
  }, [departments, leaderboard]);

  const getRankStyle = (idx, pts) => {
    if (!pts || pts <= 0) return 'bg-slate-100 text-slate-500 border-slate-200';
    if (idx === 0) return 'bg-amber-100 text-amber-800 border-amber-300';
    if (idx === 1) return 'bg-slate-200 text-slate-800 border-slate-300';
    if (idx === 2) return 'bg-orange-100 text-orange-800 border-orange-300';
    return 'bg-slate-100 text-slate-700 border-slate-200';
  };

  return (
    <div className="space-y-6 animate-fade-in pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Trophy className="w-6 h-6 text-amber-500" />
            Team Leaderboard
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Team rankings structured by Team Head, Team Leader, and Team Members with cumulative points.
          </p>
        </div>
      </div>

      <div className="card-saas grid grid-cols-1 md:grid-cols-3 gap-4 p-4 border-2 border-slate-200">
        <div className="md:col-span-2 relative">
          <Search className="w-4.5 h-4.5 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Search by team, head, leader, member name or ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input-saas w-full pl-10 text-sm"
          />
        </div>

        <div>
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="input-saas text-sm w-full"
          >
            <option value="All">All Teams / Departments</option>
            {deptNames.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-slate-900 border-t-transparent"></div>
        </div>
      ) : teams.length === 0 ? (
        <div className="bg-white rounded-2xl border-2 border-slate-200 p-10 text-center text-sm text-slate-500">
          No teams match your search.
        </div>
      ) : (
        <div className="space-y-6">
          {teams.map((team, idx) => {
            const headPhoto = getPhotoUrl(team.headEmp, backendOrigin);
            const leaderPhoto = getPhotoUrl(team.leaderEmp, backendOrigin);

            return (
              <div
                key={team.name}
                className="bg-white rounded-2xl border-2 border-slate-200 shadow-sm overflow-hidden"
              >
                {/* Team Header */}
                <div className="bg-slate-50 border-b border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-9 h-9 rounded-xl border font-extrabold text-sm flex items-center justify-center shrink-0 ${getRankStyle(idx, team.totalTeamPoints)}`}
                    >
                      {team.totalTeamPoints > 0 ? `#${idx + 1}` : '-'}
                    </span>
                    <div>
                      <h2 className="text-lg font-extrabold text-slate-900">{team.name}</h2>
                      <p className="text-xs text-slate-500 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5" />
                        {team.totalMemberCount} Active Member{team.totalMemberCount === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 font-extrabold text-sm tabular-nums">
                    <Award className="w-4 h-4 text-amber-600" />
                    {team.totalTeamPoints} Pts
                  </div>
                </div>

                {/* Team Hierarchy Body */}
                <div className="p-5 space-y-4">
                  {/* Team Head & Team Leader */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="flex items-center gap-3 p-3.5 rounded-xl bg-red-50/60 border border-red-200">
                      {headPhoto ? (
                        <img
                          src={headPhoto}
                          alt={team.headName}
                          className="w-11 h-11 rounded-full object-cover border border-red-200 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-red-600 text-white font-bold flex items-center justify-center shrink-0">
                          {(team.headName || '?').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-red-700">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Team Head
                        </div>
                        <div className="text-sm font-extrabold text-slate-900 truncate">
                          {team.headName || 'Not Assigned'}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {team.headEmp?.designation || 'Department Head'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200">
                      {leaderPhoto ? (
                        <img
                          src={leaderPhoto}
                          alt={team.teamLeaderName}
                          className="w-11 h-11 rounded-full object-cover border border-emerald-200 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center shrink-0">
                          {(team.teamLeaderName || 'L').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                          <UserCheck className="w-3.5 h-3.5" />
                          Team Leader
                        </div>
                        <div className="text-sm font-extrabold text-slate-900 truncate">
                          {team.teamLeaderName || 'Not Assigned'}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {team.leaderEmp?.designation || 'Team Lead'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Team Members */}
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Team Members ({team.regularMembers.length})
                    </div>
                    {team.regularMembers.length === 0 ? (
                      <p className="text-xs text-slate-400 italic py-2">No additional team members listed.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {team.regularMembers.map((member, mIdx) => {
                          const mPhoto = getPhotoUrl(member, backendOrigin);
                          return (
                            <div
                              key={member._id || member.employeeId || mIdx}
                              className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                            >
                              {mPhoto ? (
                                <img
                                  src={mPhoto}
                                  alt={member.name}
                                  className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded-full bg-slate-800 text-white text-xs font-bold flex items-center justify-center shrink-0">
                                  {(member.name || '?').charAt(0).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-slate-900 truncate">
                                  {member.name}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate">
                                  {member.employeeId} {member.designation ? `• ${member.designation}` : ''}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default PerformanceLeaderboard;
