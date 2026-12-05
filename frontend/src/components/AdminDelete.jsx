import { useEffect, useState } from 'react';
import axiosClient from '../utils/axiosClient';
import AdminBackButton from './AdminBackButton';

const AdminDelete = () => {
  const [problems, setProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchProblems();
  }, []);

  const fetchProblems = async () => {
    try {
      setLoading(true);
      setError(null); // Clear previous errors
      const { data } = await axiosClient.get('/problem/getAllProblem');
      setProblems(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to fetch problems');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this problem?')) return;
    
    try {
      setError(null);
      // Note: Backend route is /delete/:id
      const response = await axiosClient.delete(`/problem/delete/${id}`);
      
      if (response.status === 200) {
        // Instantly remove from UI without refreshing
        setProblems(prev => prev.filter(problem => problem._id !== id));
      }
    } catch (err) {
      console.error("Delete error details:", err.response || err);
      // Extract exact error message from backend
      const errMsg = err.response?.data?.message || err.message || 'Failed to delete problem';
      setError(`Error: ${errMsg}`);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <span className="loading loading-spinner loading-lg text-primary"></span>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4">
      <div className="flex justify-between items-center mb-6">
        <div><AdminBackButton /><h1 className="text-3xl font-bold">Delete Problems</h1></div>
      </div>

      {/* Show Error Alert if there is any error */}
      {error && (
        <div className="alert alert-error shadow-lg mb-4">
          <div>
            <svg xmlns="http://www.w3.org/2000/svg" className="stroke-current flex-shrink-0 h-6 w-6" fill="none" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{error}</span>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="table table-zebra w-full">
          <thead>
            <tr>
              <th className="w-1/12">#</th>
              <th className="w-4/12">Title</th>
              <th className="w-2/12">Difficulty</th>
              <th className="w-3/12">Tags</th>
              <th className="w-2/12">Actions</th>
            </tr>
          </thead>
          <tbody>
            {problems.map((problem, index) => (
              <tr key={problem._id}>
                <th>{index + 1}</th>
                <td>{problem.title}</td>
                <td>
                  <span className={`badge ${
                    problem.difficulty === 'easy' ? 'badge-success' 
                    : problem.difficulty === 'medium' ? 'badge-warning' 
                    : 'badge-error'
                  }`}>
                    {problem.difficulty}
                  </span>
                </td>
                <td>
                  <span className="badge badge-outline">
                    {problem.tags}
                  </span>
                </td>
                <td>
                  <div className="flex space-x-2">
                    <button 
                      onClick={() => handleDelete(problem._id)}
                      className="btn btn-sm btn-error"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        
        {problems.length === 0 && !loading && !error && (
          <div className="text-center py-10 text-gray-500">
            No problems found. Create some!
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDelete;
